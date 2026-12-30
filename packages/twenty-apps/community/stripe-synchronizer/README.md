# Stripe synchronizer

Synchronizes customers from Stripe to Twenty

## Requirements
- an `apiKey` - go to Settings > API & Webhooks to generate one
- Stripe secret API key - available in Stripe workbench

- a Twenty server that hands the raw body of a request to the function (`rawBody`, upstream since 2.2.0).
  Stripe signs the raw body. **The server of this fork (2.0.0) does not hand it over, so every webhook is
  refused there, also a correctly signed one.**

## Setup
1. Synchronize app
```bash
cd packages/twenty-apps/community/stripe-synchronizer
yarn auth
yarn sync
```
2. Go to Stripe > Workbench > Webhooks and add webhook:
- events: customer.subscription.created and customer.subscription.updated
- webhook endpoint
- destination: `{TWENTY_URL}/s/webhook/stripe`, e.g. https://workspace.twenty.com/s/webhook/stripe
3. Go to Twenty > Settings > Integrations > Stripe synchronizer > Settings and add values. `STRIPE_WEBHOOK_SECRET` is the signing secret (`whsec_...`) that Stripe shows for the webhook; requests without its signature are refused

## Flow
1. Retrieve Stripe webhook and check its signature, if it's not valid, exit
2. Check if it's either subscription created or updated, if not, exit
3. Read customer ID, sub status and quantity from webhook
4. Read customer data from Stripe API, if business name is empty, exit
5. Check if customer company exists in Twenty, if not, create it
6. Check if related person exists in Twenty, if not, create it and link to company

## Notes
- app synchronizes only new customers, those created before start of app won't be synchronized unless they're updated
- customers will be added to Twenty People object only if their name and email are filled with data, otherwise app will throw an error 

## Todo
- update app so it'll use provided Twenty generated object with native types from workspace once extending objects is possible