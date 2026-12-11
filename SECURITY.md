# Security Policy

The Ngọc Thanh project takes the security of its users, contributors, maintainers, source code, and data seriously.

We appreciate responsible security research and welcome reports that help us identify, understand, and resolve vulnerabilities.

This document explains which versions receive security updates, how to report security vulnerabilities, how reports are handled, and what security researchers can expect throughout the process.

---

## 1. Supported Versions

Security updates are provided for the currently supported major release.

| Version | Supported | Security Updates |
|---|---|---|
| 1.x.x | :white_check_mark: | Yes |
| 0.x.x | :x: | No |
| Versions below 0.x | :x: | No |
| Development branches | :warning: | No guaranteed security support |

### Version Support Policy

- The latest stable release in the `1.x` series is the primary supported version.
- Security fixes will be applied to supported releases when necessary.
- Older unsupported versions may contain vulnerabilities that have already been resolved in newer releases.
- Development and experimental branches are not guaranteed to receive security updates.
- Users are encouraged to upgrade to the latest supported release.
- The maintainers may revise the supported version policy as the project evolves.

Security fixes may be released independently of regular feature updates.

---

## 2. Reporting a Vulnerability

**Do not report security vulnerabilities through public GitHub Issues, Discussions, pull requests, or other publicly accessible channels.**

Public disclosure before a vulnerability has been assessed and addressed may expose users and the project to unnecessary risks.

### Preferred Reporting Method: GitHub Security Advisories

Please use GitHub's private vulnerability reporting mechanism:

1. Open the Ngọc Thanh repository on GitHub.
2. Navigate to the **Security** tab.
3. Select **Report a vulnerability** under Security Advisories.
4. Submit a private vulnerability report with the relevant technical information.

If private vulnerability reporting is unavailable, contact the repository maintainer through a private communication channel listed on the maintainer's GitHub profile.

Do not include credentials, API keys, access tokens, personal information, or other sensitive data in a public report.

### Information to Include

To help us investigate efficiently, please include:

- **Vulnerability title:** A short description of the issue.
- **Affected component:** The file, module, feature, or subsystem involved.
- **Affected version:** The version, branch, or commit where the issue was discovered.
- **Vulnerability description:** A clear explanation of the security weakness.
- **Reproduction steps:** Minimal steps needed to reproduce the issue safely.
- **Impact assessment:** What an attacker could potentially access, modify, or disrupt.
- **Proof of concept:** A minimal demonstration, if available.
- **Suggested mitigation:** Any potential fix or mitigation, if known.
- **Additional evidence:** Relevant logs, screenshots, or sanitized code snippets.

Please redact secrets, credentials, personal information, and other sensitive information before submitting evidence.

A complete report helps reduce investigation time and improves the accuracy of the security assessment.

---

## 3. Response Timeline

We aim to handle security reports transparently and promptly.

The following are target response times, not guaranteed resolution deadlines.

| Activity | Target Time |
|---|---|
| Initial acknowledgment | Within 5 business days |
| Initial assessment | Within 10 business days |
| Progress updates | At least every 10 business days |
| Critical vulnerability mitigation | As soon as reasonably possible |
| Security fix and disclosure | Based on severity and remediation complexity |

### Communication Expectations

After receiving a report, the maintainers aim to:

1. Acknowledge receipt of the report.
2. Review the reported vulnerability.
3. Determine whether the issue is reproducible.
4. Assess its severity and potential impact.
5. Communicate the investigation status.
6. Develop and test an appropriate mitigation or fix.
7. Coordinate responsible disclosure with the reporter.

If additional information is required, the maintainers may request clarification or further evidence.

If an investigation takes longer than expected, the reporter should receive a progress update.

---

## 4. Vulnerability Severity Classification

Reported vulnerabilities are assessed according to their technical impact, exploitability, affected components, and potential consequences for users.

The following categories provide general guidance.

### Critical

Issues that could result in severe compromise of the project or its users.

Examples:

- Remote code execution in a security-sensitive component.
- Unauthorized access to highly sensitive credentials.
- Critical authentication or authorization bypass.
- Widespread compromise of user data or project infrastructure.

### High

Issues that could significantly compromise security or expose sensitive information.

Examples:

- Unauthorized access to protected resources.
- Exposure of valid credentials or security tokens.
- Significant privilege escalation.
- Serious access-control weaknesses.

### Medium

Issues with limited or conditional security impact.

Examples:

- Restricted information disclosure.
- Security weaknesses requiring specific circumstances to exploit.
- Inadequate validation that could affect application security.

### Low

Issues with limited security impact.

Examples:

- Minor information exposure.
- Low-impact security misconfigurations.
- Security hardening opportunities without a demonstrated significant exploit.

### Informational

Reports that identify potential improvements without demonstrating an exploitable security vulnerability.

Severity classifications may change after further investigation.

---

## 5. Scope of Security Reports

The following areas are within the intended scope of security reporting when a demonstrable security impact exists.

### Application Security

- Authentication and authorization weaknesses.
- Access-control vulnerabilities.
- Input validation and output encoding issues.
- Cross-site scripting (XSS).
- Cross-site request forgery (CSRF).
- Injection vulnerabilities.
- Unsafe handling of user-controlled data.
- Security-sensitive client-side execution.

### Data and Privacy

- Unauthorized access to project or user data.
- Accidental exposure of sensitive information.
- Improper handling of credentials and tokens.
- Data integrity and confidentiality weaknesses.
- Insecure storage or transmission of sensitive information.

### AI and Runtime Security

- Prompt injection vulnerabilities with demonstrable security consequences.
- Unauthorized access to restricted AI capabilities.
- Unsafe execution of model-generated or user-controlled content.
- Security weaknesses in runtime isolation.
- Exposure of private configuration or sensitive runtime data.
- Vulnerabilities in retrieval, processing, or rendering pipelines.

### Dependencies and Third-Party Components

- Vulnerable dependencies used by the project.
- Insecure integration configurations.
- Supply-chain vulnerabilities affecting project functionality.
- Third-party components that introduce exploitable security weaknesses.

### Repository and Deployment Security

- Exposed credentials or tokens.
- Insecure GitHub Actions workflows.
- Unsafe deployment configurations.
- Unauthorized modification of release artifacts.
- Security weaknesses in build or release processes.

A report must demonstrate a meaningful security impact. The presence of a suspicious string, warning, or theoretical weakness alone does not automatically establish an exploitable vulnerability.

---

## 6. Out of Scope

The following reports are generally outside the scope of this security policy unless they demonstrate a meaningful security impact.

- Vulnerabilities in unsupported versions.
- Issues affecting only outdated browsers or unsupported environments.
- Reports based solely on automated scanner output without verification.
- Missing security headers without a demonstrated security consequence.
- Self-XSS requiring the victim to execute their own untrusted code.
- Social engineering or phishing attacks against project maintainers.
- Denial-of-service testing against public infrastructure without prior authorization.
- Physical attacks or attacks against third-party systems.
- Vulnerabilities in external services that are not controlled by this project.
- Theoretical vulnerabilities without a reproducible security impact.
- General feature requests or ordinary software bugs without security implications.

Out-of-scope reports may still be reviewed at the maintainers' discretion.

---

## 7. Responsible Disclosure

We request that security researchers follow responsible disclosure practices.

Please:

- Report vulnerabilities privately.
- Give maintainers reasonable time to investigate and address the issue.
- Avoid publicly disclosing technical details before coordinated disclosure.
- Do not access, modify, or delete data belonging to other users.
- Do not disrupt project services or infrastructure.
- Do not conduct destructive testing.
- Do not use vulnerabilities to obtain unauthorized access.
- Do not expose credentials, personal information, or private data.
- Stop testing if you encounter information that does not belong to you.

The maintainers will make reasonable efforts to coordinate disclosure with the reporter.

Public disclosure should occur after an appropriate fix or mitigation is available and the relevant parties have had a reasonable opportunity to prepare.

---

## 8. Vulnerability Handling Process

Security reports are handled through the following process.

### Step 1: Report Submission

The researcher submits a private report containing the available technical information.

### Step 2: Initial Review

The maintainers review the report and determine whether it contains sufficient information for investigation.

### Step 3: Verification

The reported issue is examined in a controlled environment to determine:

- Whether the issue can be reproduced.
- Which components and versions are affected.
- Whether the issue has a genuine security impact.
- Whether the issue is already known or previously resolved.

### Step 4: Severity Assessment

The maintainers classify the issue according to its impact and exploitability.

### Step 5: Remediation

An appropriate fix or mitigation is developed.

Depending on the vulnerability, remediation may include:

- Updating application code.
- Removing exposed credentials.
- Rotating compromised secrets.
- Updating dependencies.
- Changing security configurations.
- Restricting unsafe functionality.
- Releasing a security patch.

### Step 6: Security Verification

The fix is reviewed and tested to ensure that:

- The reported vulnerability is addressed.
- Existing functionality remains operational.
- Related security regressions are not introduced.
- Relevant security checks pass.

### Step 7: Disclosure and Release

Once appropriate, the maintainers coordinate disclosure and publish relevant security information.

A security advisory or release note may be provided when necessary.

---

## 9. If a Report Is Accepted or Declined

### Accepted Reports

If a report is accepted:

- The maintainers will investigate and prioritize remediation.
- The reporter may receive updates during the investigation.
- A security fix or mitigation will be developed when appropriate.
- The reporter may be acknowledged in the security advisory or release notes, subject to their preference.
- Relevant affected versions and remediation recommendations may be documented.

### Declined Reports

If a report is declined:

- The maintainers will provide an explanation where reasonably possible.
- The report may be classified as not reproducible, not security-related, out of scope, or a duplicate.
- Additional evidence may be considered if it materially changes the assessment.

A declined report does not prevent the reporter from providing new evidence or requesting clarification.

---

## 10. Security Updates and Notifications

Security-related changes may be communicated through:

- GitHub Security Advisories.
- GitHub Releases.
- Repository security announcements.
- Security-related commit messages.
- Relevant project documentation.

Users should monitor the repository for security updates and install supported fixes promptly.

When a vulnerability affects multiple supported components, remediation guidance may identify each affected component separately.

---

## 11. Secrets and Credential Management

The project does not intend to store real credentials, API keys, access tokens, private keys, or production secrets directly in source code.

Contributors should:

- Use environment variables for sensitive configuration.
- Use GitHub Actions Secrets for CI/CD credentials.
- Never commit real credentials to the repository.
- Use clearly identified dummy values in examples and tests.
- Rotate credentials immediately if they may have been exposed.
- Remove exposed credentials from affected code and, when necessary, address their presence in Git history.
- Avoid including sensitive values in logs, error messages, test output, or documentation.

Removing a credential from the latest version of a file does not invalidate a credential that was previously exposed. Such credentials must be revoked or rotated at the service that issued them.

Example:

```ts
const secret = process.env.STRIPE_SECRET_KEY;

if (!secret) {
  throw new Error("Missing Stripe secret configuration.");
}
```

Example values in documentation and test fixtures must be clearly identified as placeholders and must never be valid production credentials.

---

## 12. Security Responsibilities of Contributors

All contributors are expected to follow secure development practices.

Contributors should:

- Review changes for accidental secret exposure.
- Validate untrusted input.
- Avoid unsafe execution of dynamically generated content.
- Keep dependencies reasonably up to date.
- Follow least-privilege principles.
- Avoid committing sensitive configuration.
- Review GitHub Actions permissions.
- Add regression tests for resolved security vulnerabilities when appropriate.
- Report suspected security issues privately.

Security-sensitive changes may require additional review before merging.

---

## 13. Safe Harbor

We support good-faith security research conducted responsibly and in accordance with this policy.

To the extent permitted by applicable law, the maintainers will not pursue legal action against researchers who:

- Make a good-faith effort to follow this policy.
- Avoid accessing or modifying data that does not belong to them.
- Avoid disrupting services or infrastructure.
- Do not exploit vulnerabilities for personal gain.
- Report discovered vulnerabilities privately and responsibly.

This safe-harbor statement does not authorize activities that violate applicable laws, affect third-party systems, or exceed the scope of this policy.

If you are uncertain whether a particular test is permitted, contact the maintainers privately before proceeding.

---

## 14. Recognition

We appreciate the contributions of security researchers who help improve the safety and reliability of Ngọc Thanh.

With the researcher's consent, responsible reporters may be acknowledged in:

- Security advisories.
- Release notes.
- Project documentation.
- A future security acknowledgments section.

Recognition is optional and will not require the disclosure of personal information.

---

## 15. Policy Maintenance

This security policy may be updated as the project architecture, supported versions, development practices, and security requirements evolve.

The latest published version of this document in the official Ngọc Thanh repository is the authoritative version.

For security-related questions, use the private reporting methods described in Section 2.

---

**Project:** Ngọc Thanh  
**Repository:** https://github.com/thandanh83-sys/JadeVerse  
**Security Policy:** `SECURITY.md`  
**Supported Release Line:** `1.x.x`  
**Responsible Disclosure:** Private reporting through GitHub Security Advisories

Thank you for helping keep Ngọc Thanh secure.
