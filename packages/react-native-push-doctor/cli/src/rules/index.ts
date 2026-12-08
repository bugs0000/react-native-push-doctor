import { payloadRules } from '../payload/rules';
import { androidRules } from './android';
import { projectRules } from './deps';
import { iosRules } from './ios';

/** All built-in `check` rules, in display order. */
export const projectRuleDefs = [...androidRules, ...iosRules, ...projectRules];
/** All built-in `lint-payload` rules. */
export const payloadRuleDefs = payloadRules;
