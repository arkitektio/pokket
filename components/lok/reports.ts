import type { ListBugReportFragment } from '@/lib/lok/api/graphql';
import { relative } from './parts';

/** What a report is about, in a line: its app and version, who sent it, when. */
export const reportLine = (report: ListBugReportFragment) =>
  [
    report.release ? `${report.release.app.identifier} ${report.release.version}` : report.client?.name,
    report.reporter?.username,
    relative(report.createdAt),
  ]
    .filter(Boolean)
    .join(' · ');
