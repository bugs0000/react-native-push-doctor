#import "PushDoctor.h"

#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>
#import <Intents/Intents.h>
#import <sys/utsname.h>

// Doc URLs per probe are repeated in src/sources.ts (item.source.url).

static NSString *const kCacheDefaultsPrefix = @"com.pushdoctor.cache.";

static NSDictionary *PDUnsupported(NSString *reason)
{
  return @{ @"__unsupported" : reason ?: @"" };
}

static NSString *PDModelIdentifier(void)
{
  struct utsname info;
  uname(&info);
  NSString *model = [NSString stringWithCString:info.machine encoding:NSUTF8StringEncoding];
  NSString *sim = NSProcessInfo.processInfo.environment[@"SIMULATOR_MODEL_IDENTIFIER"];
  return sim.length ? sim : (model ?: @"unknown");
}

/// aps-environment from embedded.mobileprovision. Absent in App Store builds
/// (Apple strips the profile), so "null" there means "can't tell", not "missing".
static id PDApsEnvironment(void)
{
  NSString *path = [NSBundle.mainBundle pathForResource:@"embedded" ofType:@"mobileprovision"];
  if (!path) {
    return [NSNull null];
  }
  NSData *data = [NSData dataWithContentsOfFile:path];
  if (!data) {
    return [NSNull null];
  }
  NSString *raw = [[NSString alloc] initWithData:data encoding:NSISOLatin1StringEncoding];
  NSRange start = [raw rangeOfString:@"<?xml"];
  NSRange end = [raw rangeOfString:@"</plist>"];
  if (start.location == NSNotFound || end.location == NSNotFound || end.location < start.location) {
    return [NSNull null];
  }
  NSString *xml = [raw substringWithRange:NSMakeRange(start.location, NSMaxRange(end) - start.location)];
  NSDictionary *plist = [NSPropertyListSerialization propertyListWithData:[xml dataUsingEncoding:NSISOLatin1StringEncoding]
                                                                  options:NSPropertyListImmutable
                                                                   format:nil
                                                                    error:nil];
  id env = plist[@"Entitlements"][@"aps-environment"];
  return [env isKindOfClass:NSString.class] ? env : [NSNull null];
}

@implementation PushDoctor

RCT_EXPORT_MODULE(PushDoctor)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativePushDoctorSpecJSI>(params);
}

// --------------------------------------------------------------- snapshot

// https://developer.apple.com/documentation/usernotifications/unusernotificationcenter/getnotificationsettings(completionhandler:)
// https://developer.apple.com/documentation/usernotifications/unnotificationsettings
- (void)getIosSnapshot:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [[UNUserNotificationCenter currentNotificationCenter] getNotificationSettingsWithCompletionHandler:^(
                                                            UNNotificationSettings *s) {
    NSMutableDictionary *settings = [NSMutableDictionary dictionary];
    settings[@"authorizationStatus"] = @(s.authorizationStatus);
    settings[@"alertSetting"] = @(s.alertSetting);
    settings[@"soundSetting"] = @(s.soundSetting);
    settings[@"badgeSetting"] = @(s.badgeSetting);
    settings[@"lockScreenSetting"] = @(s.lockScreenSetting);
    settings[@"notificationCenterSetting"] = @(s.notificationCenterSetting);
    settings[@"carPlaySetting"] = @(s.carPlaySetting);
    settings[@"alertStyle"] = @(s.alertStyle);
    settings[@"showPreviewsSetting"] = @(s.showPreviewsSetting);
    settings[@"criticalAlertSetting"] = @(s.criticalAlertSetting);
    settings[@"providesAppNotificationSettings"] = @(s.providesAppNotificationSettings);
    settings[@"announcementSetting"] = @(s.announcementSetting);
    if (@available(iOS 15.0, *)) {
      settings[@"timeSensitiveSetting"] = @(s.timeSensitiveSetting);
      settings[@"scheduledDeliverySetting"] = @(s.scheduledDeliverySetting);
      settings[@"directMessagesSetting"] = @(s.directMessagesSetting);
    }

    // UIApplication state must be read on the main thread.
    dispatch_async(dispatch_get_main_queue(), ^{
      UIApplication *app = UIApplication.sharedApplication;
      UIDevice *device = UIDevice.currentDevice;
      NSMutableDictionary *out = [NSMutableDictionary dictionary];
      out[@"device"] = @{
        @"model" : PDModelIdentifier(),
        @"systemName" : device.systemName ?: @"iOS",
        @"systemVersion" : device.systemVersion ?: @"",
      };
      out[@"bundleId"] = NSBundle.mainBundle.bundleIdentifier ?: @"";
      out[@"settings"] = settings;
      // https://developer.apple.com/documentation/uikit/uiapplication/backgroundrefreshstatus
      out[@"backgroundRefreshStatus"] = @(app.backgroundRefreshStatus);
      // https://developer.apple.com/documentation/foundation/processinfo/islowpowermodeenabled
      out[@"lowPowerMode"] = @(NSProcessInfo.processInfo.isLowPowerModeEnabled);
      // https://developer.apple.com/documentation/uikit/uiapplication/isregisteredforremotenotifications
      out[@"registeredForRemoteNotifications"] = @(app.isRegisteredForRemoteNotifications);

      // https://developer.apple.com/documentation/intents/infocusstatuscenter
      // Reading never prompts; isFocused is nil unless the app was authorized.
      if (@available(iOS 15.0, *)) {
        INFocusStatusCenter *fc = INFocusStatusCenter.defaultCenter;
        BOOL authorized = fc.authorizationStatus == INFocusStatusAuthorizationStatusAuthorized;
        NSNumber *focused = authorized ? fc.focusStatus.isFocused : nil;
        out[@"focus"] = @{ @"authorized" : @(authorized), @"isFocused" : focused ?: [NSNull null] };
      } else {
        out[@"focus"] = PDUnsupported(@"ios<15");
      }

      out[@"entitlements"] = @{ @"apsEnvironment" : PDApsEnvironment(), @"timeSensitive" : [NSNull null] };
      out[@"attestations"] = PDUnsupported(@"js-cache");
      resolve(out);
    });
  }];
}

- (void)getAndroidSnapshot:(JS::NativePushDoctor::SpecGetAndroidSnapshotOptions &)options
                   resolve:(RCTPromiseResolveBlock)resolve
                    reject:(RCTPromiseRejectBlock)reject
{
  reject(@"E_WRONG_PLATFORM", @"getAndroidSnapshot is Android only", nil);
}

- (void)getSystemProperties:(NSArray *)keys resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve(@{});
}

- (void)openIntents:(NSArray *)intents resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  reject(@"E_WRONG_PLATFORM", @"openIntents is Android only", nil);
}

// ------------------------------------------------------------- permission

// https://developer.apple.com/documentation/usernotifications/unusernotificationcenter/requestauthorization(options:completionhandler:)
- (void)requestNotificationPermission:(NSArray *)iosOptions
                              resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject
{
  UNAuthorizationOptions opts = 0;
  for (id o in iosOptions) {
    if (![o isKindOfClass:NSString.class]) {
      continue;
    }
    if ([o isEqualToString:@"alert"]) opts |= UNAuthorizationOptionAlert;
    else if ([o isEqualToString:@"sound"]) opts |= UNAuthorizationOptionSound;
    else if ([o isEqualToString:@"badge"]) opts |= UNAuthorizationOptionBadge;
    else if ([o isEqualToString:@"carPlay"]) opts |= UNAuthorizationOptionCarPlay;
    else if ([o isEqualToString:@"provisional"]) opts |= UNAuthorizationOptionProvisional;
    else if ([o isEqualToString:@"criticalAlert"]) opts |= UNAuthorizationOptionCriticalAlert;
    else if ([o isEqualToString:@"providesAppNotificationSettings"]) opts |= UNAuthorizationOptionProvidesAppNotificationSettings;
  }
  if (opts == 0) {
    opts = UNAuthorizationOptionAlert | UNAuthorizationOptionSound | UNAuthorizationOptionBadge;
  }
  UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
  [center getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *s) {
    if (s.authorizationStatus == UNAuthorizationStatusDenied) {
      // iOS never shows the dialog again: only Settings can change it.
      resolve(@"blocked");
      return;
    }
    // Authorized: still call requestAuthorization. It returns at once without UI
    // when nothing new is asked, but it is the only way to add options later
    // (criticalAlert, providesAppNotificationSettings) after the first grant.
    // notDetermined, provisional, ephemeral: the dialog can still be shown.
    [center requestAuthorizationWithOptions:opts
                          completionHandler:^(BOOL granted, NSError *error) {
                            if (error) {
                              reject(@"E_PERMISSION", error.localizedDescription, error);
                              return;
                            }
                            resolve(granted ? @"granted" : @"denied");
                          }];
  }];
}

- (void)requestIgnoreBatteryOptimizations:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  reject(@"E_WRONG_PLATFORM", @"requestIgnoreBatteryOptimizations is Android only", nil);
}

// https://developer.apple.com/documentation/uikit/uiapplication/opennotificationsettingsurlstring (iOS 15.4+)
// https://developer.apple.com/documentation/uikit/uiapplication/opensettingsurlstring
- (void)openIosSettings:(NSString *)kind resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    NSString *urlString = UIApplicationOpenSettingsURLString;
    if ([kind isEqualToString:@"notifications"]) {
      if (@available(iOS 15.4, *)) {
        urlString = UIApplicationOpenNotificationSettingsURLString;
      }
    }
    NSURL *url = [NSURL URLWithString:urlString];
    [UIApplication.sharedApplication openURL:url
                                     options:@{}
                           completionHandler:^(BOOL success) {
                             resolve(@{ @"opened" : @(success), @"url" : urlString });
                           }];
  });
}

// ----------------------------------------------------- priority (Android only)

- (void)recordRemoteMessage:(NSDictionary *)message
{
  // FCM priority downgrades are an Android concept; nothing to record on iOS.
}

- (void)clearPriorityHistory:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve(nil);
}

// ------------------------------------------------------------- tiny cache

- (void)readCache:(NSString *)key resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  NSString *v = [NSUserDefaults.standardUserDefaults stringForKey:[kCacheDefaultsPrefix stringByAppendingString:key]];
  resolve(v ?: [NSNull null]);
}

- (void)writeCache:(NSString *)key
             value:(NSString *)value
           resolve:(RCTPromiseResolveBlock)resolve
            reject:(RCTPromiseRejectBlock)reject
{
  [NSUserDefaults.standardUserDefaults setObject:value forKey:[kCacheDefaultsPrefix stringByAppendingString:key]];
  resolve(nil);
}

@end
