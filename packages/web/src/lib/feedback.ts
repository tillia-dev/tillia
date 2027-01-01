/**
 * Where feedback goes: the repo's issue forms, opened in the browser, so
 * people see everything before they send it. An issue is public and this is a
 * health app: only the version is filled in for them, never an error, an
 * address or the page they were on (its URL can name a record).
 */
const REPO = "https://github.com/tillia-dev/tillia";

/** `version` is the field of that id in .github/ISSUE_TEMPLATE/bug_report.yml. */
export function bugReportUrl(version?: string) {
	const query = new URLSearchParams({ template: "bug_report.yml" });
	if (version) query.set("version", version);
	return `${REPO}/issues/new?${query}`;
}

export const ideaUrl = `${REPO}/issues/new?template=feature_request.yml`;

export const releaseUrl = (version: string) =>
	`${REPO}/releases/tag/v${version}`;
