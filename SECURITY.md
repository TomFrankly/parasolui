# Security

Please don't open a public issue for a security problem. Report it through GitHub's private
vulnerability reporting: the repository's **Security** tab, then **Report a vulnerability**.

Include what you found, how to reproduce it, and which package and commit it affects (an app's copy
of the kit records its commit in its `kit-commit.txt`). You'll get an answer within a week.

Fixes land on `main` with a GitHub security advisory that names the commit. Only the newest `main` is
supported. An app holds its own copy of the kit, so a fix reaches it when it takes that commit:
`npm run kit:sync`. Watch the repository's security advisories (**Watch**, **Custom**, **Security
alerts**) to hear about one.

The kit is the interface only. Signing people in, checking what they may do, and storing their data
and files safely are the app's.
