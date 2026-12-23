# Deployment and verification log

This is the detailed record that used to live in the README: how Sunset was deployed to a Jira test site, its implementation boundaries, and what has and has not been verified.

## Deploy to a Jira test site

Sunset is registered in the Sunset Development developer space and deployed to the Forge development environment as app `337563f6-18a0-4a57-83e3-d9e30dc936d7`. On November 10, 2026 it was installed on `one-atlas-isyq.atlassian.net` and exercised with labelled synthetic Jira issues. Development version 2.2.0 passed the live registration, status transition, task creation, extension, retirement, and reload checks described below. On November 11, version 2.4.0 added Sunset Guide and a read-only Atlassian MCP tool; version 2.5.0 added a project review queue and safer task content; version 2.6.0 removed the source key from new task properties. Production version 2.2.0 was deployed and its Jira installation link enabled on November 11. An independent installation remains untested. Forks must register a separate app under their own account.

```sh
npm run forge -- login
npm run forge -- register
npm run build
npm run forge -- lint
npm run forge -- deploy
npm run forge -- install
```

Select your own developer account and a Jira test site. `forge register` replaces the placeholder app ID. Access Sunset from the project sidebar or the issue's Apps panel. Registration needs the source issue key, prerequisite key, actual target status, reason and review date. Prerequisites are checked on opening/refreshing the UI. A daily job emails owners about arrived review dates; it does not check prerequisites.

## Implementation boundaries

- Conditions can be an issue status, an unreleased version of the prerequisite's project, or a production deployment. Teamwork Graph and Marketplace submission are not implemented.
- The production condition uses Jira's documented development JQL fields, which match environment and state independently. To avoid treating a staging success as a production one, Sunset requires a successful state, a production environment, and no other deployment state on the issue. An issue with an old failed deployment can therefore stay unconfirmed; the review date still brings it back. These fields do not cover Bamboo.
- Review reminders run daily as the app, once per decision and review date. If Jira does not confirm the owner's access to the source issue, no email is sent. An email with an uncertain result is not retried.
- Sunset Guide is a `rovo:agent` backed by the read-only `get-sunset-decisions` and `get-sunset-review-queue` actions. The same actions are exposed through `rovo:mcp`. Both agent actions were exercised live on the demo tenant; an external MCP client has not been exercised yet. The tools recheck source issue visibility with `asUser` before returning records.
- All Jira access except the daily reminder uses `asUser`; source visibility is checked before returning stored records, and Edit issues is checked before mutations. Evidence that cannot be read is Unknown.
- An atomic KVS `FAIL_IF_EXISTS` claim prevents concurrent task requests from creating duplicates. After an ambiguous Jira response the claim stays pending; it is never automatically retried. An administrator must find the task by label `sunset-<decision UUID>` and reconcile the `task:<UUID>` storage record. Never remove the claim without checking Jira.
- Edit locks fail closed if the invocation terminates unexpectedly; an administrator can reconcile the `edit:<UUID>` key. Storage contains private, installation-scoped records; users with source edit access can update them.
- Decision listing follows Forge KVS cursors so records beyond the first 100 are not silently omitted. It still scans all installation records and refreshes visible prerequisites per record; a source-key index and page-by-page UI are needed before larger deployments.
- Retirement task creation requires a standard issue type named Task with no extra mandatory fields. Jira validation errors retain an uncertain claim and require reconciliation.
- A retirement task has a generic summary and instructions so it does not copy a restricted source issue's title, reason, or prerequisite summary into a broader audience. When Jira provides a source issue security level, Sunset applies it to the task. The task's opaque Sunset reference and issue property link it back to the stored decision; automatic Jira issue-link creation is not implemented.
- Source instructions are plain text, never executable prompts. No external model, payment service, analytics or hosted backend is used.

## Verification still needed

Version and deployment conditions and review reminders have not run on a Jira site yet. Check there that the app can look up another user's issue access, that the email arrives, and that the deployment query matches a real production deployment.

Exercise source/prerequisite permission differences, required fields in other Jira projects, and task creation as two users. Test a reopened prerequisite before retirement, ambiguous Jira task responses, the MCP transport, and a real team pilot. This synthetic tenant run does not establish product demand or general compatibility.

## Local verification results

- TypeScript and Vite production build pass.
- 20 unit tests pass, including concurrent requests, uncertain remote-write recovery, reminders, and retired evidence display. Five of them run the real resolvers against a simulated Jira with two users: the limited user cannot list, read or change a workaround on a restricted issue, and a restricted prerequisite shows Unknown. This does not replace the live two-user test.
- Four production-browser tests pass in Edge: complete lifecycle/persistence, registration/filtering, desktop and mobile layout without horizontal overflow.
- Production dependency audit reports zero known vulnerabilities after the pinned transitive patches. The full development tree still reports 33 advisories, including 10 high, primarily in the Forge CLI toolchain; review those before distributing development tooling. No forced SDK downgrades were applied.
- Authenticated Forge lint passes with no issues. Development deployment succeeds and is reported eligible for Runs on Atlassian. On the live tenant, PLAT-33510 registered a temporary workaround waiting for PLAT-33511. Sunset showed To Do, then Done after a manual refresh; created verification task PLAT-33512; saved an extension and a synthetic retirement note; and persisted the decision, task reference, evidence, and history across reloads. A missing observation argument in the Forge resolver and retired evidence display were found during this run, fixed, and redeployed.
- Sunset Guide was selected in Jira's Rovo chat and invoked the Forge action for PLAT-33510. Its answer correctly returned Retired, PLAT-33511 at Done, review date 2026-12-10, and retirement task PLAT-33512. The first invocation exposed an unnecessary `context.accountId` check; the action now relies on its permission-filtered `asUser` Jira read, and the subsequent live invocation passed.
- Development version 2.5.0 added cursor-based record listing, a generic retirement-task body, and a project review-queue action. In Jira Rovo, Sunset Guide invoked `get-sunset-review-queue` for project PLAT. With one active synthetic decision it returned PLAT-33510, cited PLAT-33511 at Done, the December 10 review date, and the need for human verification. The first empty-queue invocation correctly returned no active decisions when only a retired record existed.
- Development version 2.5.0 created task PLAT-33513 for the new synthetic decision. The Jira task showed only a generic summary, verification instructions, and an opaque reference. Jira applied the project's default assignee and Critical priority; task assignment and priority are not controlled by Sunset.
- The earlier synthetic task PLAT-33512, created before this change, had its summary and description replaced with the generic format in Jira. Its historical Jira changes and issue property were not purged; the content was synthetic.
- The private production build was installed on the same demo tenant. A new decision for PLAT-33510 using prerequisite PLAT-33511 showed Condition met with current status Done and remained visible after reloading the Jira page. Production task creation and Rovo were not rerun. Distribution is still private.
- Offline validation with the installed `@forge/manifest` validator passes with zero errors. This does not replace authenticated Forge lint or tenant testing.
