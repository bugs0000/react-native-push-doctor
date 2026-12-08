import { sourceRefs, type PolicyData } from '../policy/policy';
import type { Finding, RuleMeta, SourceRef } from '../types';

export interface RuleDef<Ctx> extends Omit<RuleMeta, 'sources' | 'docsUrl'> {
  /** Keys into policy-data.json `sources`; the first one is the "Learn more" link unless docsKey is set. */
  sourceKeys?: string[];
  docsKey?: string;
  /** Third-party rules may give sources and docsUrl directly instead of policy keys. */
  sources?: SourceRef[];
  docsUrl?: string;
  check(ctx: Ctx): Finding[] | Promise<Finding[]>;
}

export interface MaterializedRule<Ctx> {
  meta: RuleMeta;
  check(ctx: Ctx): Finding[] | Promise<Finding[]>;
}

export function materialize<Ctx>(
  def: RuleDef<Ctx>,
  policy: PolicyData
): MaterializedRule<Ctx> {
  const {
    sourceKeys = [],
    docsKey,
    check,
    sources: given = [],
    docsUrl: givenDocs,
    ...rest
  } = def;
  const sources = [...sourceRefs(policy, sourceKeys), ...given];
  const docsUrl =
    givenDocs ??
    policy.sources[docsKey ?? sourceKeys[0] ?? '']?.url ??
    sources[0]?.url ??
    '';
  return { meta: { ...rest, docsUrl, sources }, check };
}
