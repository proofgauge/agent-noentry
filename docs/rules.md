# Detection rules

Generated from src/rules.js. Every rule cites the official format documentation or standard it is based on. Values are never stored: only the rule id, file path, line number and (optionally) the last 4 characters of long values are kept, for on-screen masking.

## File rules (by name or path)

| Rule id | What | Default level | Source |
|---|---|---|---|
| file.env | Environment file | red (must protect) | <https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/><br><https://nextjs.org/docs/app/guides/environment-variables> |
| file.env.sample | Sample file | green (safe to read) | <https://nextjs.org/docs/app/guides/environment-variables> |
| file.envrc | direnv file | yellow (check) | <https://direnv.net/> |
| file.devvars | Cloudflare Workers local secrets | red (must protect) | <https://developers.cloudflare.com/workers/configuration/secrets/> |
| file.azure.localsettings | Azure Functions local settings | yellow (check) | <https://learn.microsoft.com/en-us/azure/azure-functions/functions-develop-local> |
| file.pem | Key or certificate file | yellow (check) (content check: privateKeyBlock) | <https://www.rfc-editor.org/rfc/rfc7468> |
| file.pkcs12 | PKCS#12 key bundle | red (must protect) | <https://www.rfc-editor.org/rfc/rfc7292> |
| file.java.keystore | Java keystore | yellow (check) | <https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html> |
| file.ssh.private | SSH private key | red (must protect) | <https://man.openbsd.org/ssh-keygen> |
| file.aws.credentials | AWS credentials | red (must protect) | <https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-files.html> |
| file.gcloud.adc | Google Cloud credentials | red (must protect) | <https://cloud.google.com/docs/authentication/application-default-credentials> |
| file.gcp.serviceaccount | Google Cloud service account key | red (must protect) (content check: serviceAccountJson) | <https://cloud.google.com/iam/docs/keys-create-delete> |
| file.kubeconfig | Kubernetes config | yellow (check) | <https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/> |
| file.docker.config | Docker login | yellow (check) (content check: dockerAuths) | <https://docs.docker.com/reference/cli/docker/login/> |
| file.npmrc | npm token | red (must protect) (content check: npmAuthToken) | <https://docs.npmjs.com/cli/v10/configuring-npm/npmrc> |
| file.pypirc | PyPI login | yellow (check) (content check: iniPassword) | <https://packaging.python.org/en/latest/specifications/pypirc/> |
| file.netrc | .netrc login | red (must protect) | <https://everything.curl.dev/usingcurl/netrc.html> |
| file.pgpass | PostgreSQL password file | red (must protect) | <https://www.postgresql.org/docs/current/libpq-pgpass.html> |
| file.git.credentials | git stored credentials | red (must protect) | <https://git-scm.com/docs/git-credential-store> |
| file.terraform.state | Terraform state | yellow (check) | <https://developer.hashicorp.com/terraform/language/state/sensitive-data> |
| file.terraform.tfvars | Terraform variables | yellow (check) | <https://developer.hashicorp.com/terraform/language/values/variables> |
| file.htpasswd | Web server password file | red (must protect) | <https://httpd.apache.org/docs/2.4/programs/htpasswd.html> |
| file.keepass | Password database | red (must protect) | <https://keepass.info/help/kb/kdbx.html> |
| file.rails.masterkey | Rails master key | red (must protect) | <https://guides.rubyonrails.org/security.html> |
| file.sqlite | Database file | gray (probably fine) | <https://www.sqlite.org/fileformat.html> |

## Content rules (inside text files up to 512 KB)

| Rule id | What | Default level | Source |
|---|---|---|---|
| token.aws.accesskeyid | AWS access key | red (must protect) | <https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_identifiers.html> |
| token.github | GitHub token | red (must protect) | <https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-authentication-to-github> |
| key.private.block | Private key text | red (must protect) | <https://www.rfc-editor.org/rfc/rfc7468><br><https://man.openbsd.org/ssh-keygen> |
| token.stripe.live | Stripe live key | red (must protect) | <https://docs.stripe.com/keys> |
| token.stripe.test | Stripe test key | yellow (check) | <https://docs.stripe.com/keys> |
| token.slack | Slack token | red (must protect) | <https://docs.slack.dev/authentication/tokens> |
| token.google.apikey | Google API key | yellow (check) | <https://cloud.google.com/docs/authentication/api-keys> |
| token.jwt | JSON Web Token | yellow (check) | <https://www.rfc-editor.org/rfc/rfc7519> |
| connection.userinfo.password | Connection string with password | red (must protect) | <https://www.rfc-editor.org/rfc/rfc3986#section-3.2.1> |
| assign.secret.name | Value named KEY/SECRET/TOKEN etc. | yellow (check) | <https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html> |

Findings inside folders such as test/, docs/, examples/ are lowered one level. Values that look like placeholders (for example "example", "changeme", "xxxx") are skipped. Sample files such as .env.example are green unless they contain a real-looking value.
