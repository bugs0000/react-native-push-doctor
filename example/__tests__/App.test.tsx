/**
 * @format
 */
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

// safe-area-context renders nothing until native insets arrive; use its official jest mock.
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default
);

test('renders every tab without crashing (core runs headless in jest)', async () => {
  let root: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    root = ReactTestRenderer.create(<App />);
  });
  for (const tab of ['Custom', 'Core', 'Raw', 'Gallery', 'Health']) {
    await ReactTestRenderer.act(async () => {
      root.root.findByProps({ testID: `tab-${tab}` }).props.onPress();
    });
  }
  await ReactTestRenderer.act(async () => {
    root.root.findByProps({ testID: 'profile-custom' }).props.onPress();
  });
  await ReactTestRenderer.act(async () => {
    root.unmount();
  });
});
