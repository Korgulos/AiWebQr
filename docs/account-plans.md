# Free and Pro roadmap

| Phase                         | Free                                                | Pro                                                                   |
| ----------------------------- | --------------------------------------------------- | --------------------------------------------------------------------- |
| Dynamic links (implemented)   | Branded Continue page for dynamic QR links          | Direct redirect using the existing subscription flag                  |
| Campaign limits (implemented) | Up to 3 active campaigns                            | Up to 100 active campaigns                                            |
| Analytics (implemented)       | 30 days of activity                                 | 365 days of available history, device breakdowns and daily CSV export |
| Design and organization       | Basic QR customization, search, filters and archive | Saved standard QR styles (implemented), folders (implemented), bulk move, archive and restore (implemented), more design variants          |
| Custom domains                | QR Gen Me links                                     | A verified custom domain (implemented, hosting setup required)                                              |
| Billing                       | Free account                                        | Paddle checkout, subscription portal and signed status updates (implemented, provider setup required) |

Standard static QR codes remain independent of account plans. Do not impose scan quotas. Campaign limits apply to new activations and reactivations. Existing active campaigns continue working after a downgrade, even if the account is above its new limit.

The Free Continue page currently uses QR Gen Me branding and has no ad network. Treat any future advertising integration as a separate phase.

Saved standard QR styles retain colors, gradients, shapes and frames. QR payloads, logo image files and export formats are independent of the preset.

Campaign folders and assignments are preserved on downgrade. Free accounts can still browse their existing folders.

## Custom QR domain setup

Configure the canonical HTTPS origin and accepted first-party host aliases through the variables in `.env.example`. Set the project ID and a Vercel token authorized to read project domain and DNS configuration. Enable this only on the deployment that serves customer QR domains.

The Pro customer registers one public hostname in Account settings and creates the supplied TXT record. An administrator attaches the hostname to the same Vercel project and supplies the project-specific DNS records from Vercel. The customer can then verify it and select it in the QR design panel for a tracked campaign.

Only the tracked redirect route is available on a verified custom host. Existing branded codes continue working after a downgrade and use the Free Continue page. Keep verified hostnames attached while printed codes are in circulation.

## Paddle billing setup

1. Use a Paddle sandbox account and an isolated development database. Apply migration 011.
2. Create a recurring Pro price in the desired currency and billing interval. Configure that price ID, a scoped Paddle API key, and the matching client-side token using the variables in `.env.example`.
3. Set the Paddle default payment link to the test site's HTTPS `/billing/checkout` URL. For production, use the approved live website and its live credentials and price.
4. Send `transaction.completed` and the subscription events `subscription.created`, `subscription.activated`, `subscription.updated`, `subscription.trialing`, `subscription.past_due`, `subscription.paused`, `subscription.resumed`, and `subscription.canceled` to `/api/billing/webhook`. Set its signing secret separately from the API key.
5. Test checkout, the billing portal, cancellation, and the return to Free using sandbox payments before enabling live billing.

Paddle needs API permissions for reading and writing transactions, reading subscriptions, and creating customer portal sessions. Pro is granted after Paddle confirms the subscription, and past-due subscribers retain access while Paddle retries collection. A customer with an open subscription must cancel it before deleting the account.
