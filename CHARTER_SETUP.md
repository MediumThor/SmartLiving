# Lessons, boat deliveries, calendar subscriptions, charter agreements and inbox email

Deploy the functions **before** shipping the new guest page. A frontend-only deploy will break guest links. The existing website uses Vite and Firestore; this adds a separate Firebase Functions codebase in `us-central1`. The old EmailJS and Twilio instructions do not configure it.

## Lessons and scheduling

1. In **Inbox**, filter by **Lesson**, open the inquiry and choose **Book lesson**. Assign it to a matching session with space or create one. For phone bookings use **Lessons → New lesson** or open a session to add a student. The public course catalog is still inquiry-only. `functions/courses.json` supplies the six names, prices and default durations to both pages.
2. Confirm the dates, daily teaching hours, time zone, location, seats and per-student price and deposit. Enter the cumulative **Total paid** for each student, including any deposit. These are records of payments received elsewhere, not a checkout. Save before sending invitations.
3. Use **Preview waiver email** → **Send waiver** or **Copy link** for each student. A private link opens `/lesson-registration/:id#token` once for submission. Refresh the lesson to check signatures. Changing the itinerary, location, course or pricing invalidates old invitations and requires fresh signatures. Send new invitations manually. Notify students directly of cancellations and other changes. Have the operator review the waiver wording and retention policy before live use.
4. **Schedule** shows all teaching days and published charters in the viewing device’s time zone. Pending lessons hold seats and time. Completed charters indicate returned paperwork, not an ended trip. The dashboard checks conflicts on the server when saving a lesson or publishing a charter; drafts, cancelled lessons and legacy records without usable dates are excluded. Review any skipped records listed below the schedule. Old client versions writing charters directly cannot enforce this check.

## Boat deliveries and invoices

1. `/deliveries` and the **Boat Deliveries** contact option use `submitDeliveryInquiry`. This public function validates contact, vessel, route and optional dates and saves a `contactMessages` entry with the existing subject, a readable message and structured `delivery` fields. The existing inbox alert and reply flow still applies. Inquiries don’t reserve time.
2. Open **Inbox → Delivery → Book delivery**, including for older free-form inquiries, or **Deliveries → New delivery** for a phone booking. Check both dates and times in a single time zone. Saving reserves the entire interval, including nights, against lessons, charters and other deliveries. Pending bookings hold time; cancelled ones don’t. A cancelled delivery can be reopened from its original inquiry. Only “Boat delivery” and schedule information appear in the Apple feed.
3. Enter charges in USD, total payments received elsewhere (including deposits), an optional due date and payment instructions. A zero-price booking can be saved before pricing. Save changes, then choose **Preview invoice**. Review the recipient, amounts and email before choosing **Send invoice**. Saving and previewing never email customers. This sends an itemized email, not a checkout or an automatic charge.
4. Linked bookings use the original inquiry email. Changes require a fresh preview; previews expire after one hour. The invoice number stays the same across updates. Check the last sent timestamp and recipient before resending. A send records mail-provider acceptance, not final delivery. If send status is uncertain, check Resend before resending.

Deploy `submitDeliveryInquiry`, `listDeliveries`, `saveDelivery`, `previewDeliveryInvoice`, `sendDeliveryInvoice` and the updated schedule, booking and mail functions **before the frontend** using the codebase command below. The existing `operators` and Resend setup applies. No rules change or new index is needed: `deliveries` and its `invoiceMail` subcollections (preview and sent copies) stay server-only. Include these records in the customer data retention policy.

## Apple Calendar

Choose **Schedule → Apple Calendar → Create private link → Subscribe in Apple Calendar**. Select iCloud for the subscription if it should appear across devices. Alternatively, copy the HTTPS URL into **File → New Calendar Subscription** on Mac or **Calendars → Add Calendar → Add Subscription Calendar** on iPhone. Subscribe instead of importing a one-time file. No Apple password or app-specific password is needed.

The feed is read-only. Apple refreshes on its own schedule; personal Apple events never block website bookings. Check a test lesson, date change and cancellation on a device after deployment. Titles and UTC times are shared, not names, contact information, locations or payment amounts. Treat the URL like a password; protect HTTP request logs containing the URL. The link is shown only when generated. **Replace link** invalidates the old one; subscribe again. **Disable link** stops future fetches; remove the subscription in Calendar to clear cached copies.

## Brian's charter workflow

1. Sign in to **Inbox**, or use the link in a new inquiry notification to open that message directly. Select a charter, lesson or contact message. Type a response or choose an editable **Quick reply**, then **Preview reply** → **Send reply**. No agreement link is attached. Unsent drafts stay separate while switching messages in the open inbox; leaving or refreshing it clears them. Flag a message for follow-up or use **… → Mark reviewed** if it needs no answer.
2. When a charter guest is ready, choose **Create agreement** below the reply box. The inquiry supplies the contact details, preferred date, type and party size. A standalone agreement can also start in **Charters → Registrations**.
3. Set the itinerary in marina local time, vessel, fee and deposit. Select any equipment/services from the dropdown. Prices are per line for the whole charter; zero means included. **Save draft** is private. **Review agreement** → **Create link & preview email** publishes the agreement and reserves the time, without sending an email.
4. On saved agreements, choose **Preview email** or **Copy link**. Add a personal note, check the recipient, subject and welcome message, then choose **Send agreement**. Cancelling leaves the link available. Anyone with the complete URL, including the part after `#`, can access it until submission. Changing the email creates a new link. Delete an unwanted registration to invalidate it. Never publicly post a link.
5. The guest reviews the price and itinerary, supplies contact, safety and roster details, accepts the terms and waiver and submits once. No login or attachment is required. No payment is taken. Returning to the link does not reveal answers. Brian receives a notification and can open the registration to print the trip summary. To revise a completed agreement, create a new one.
6. In **Charters → Registrations**, select **Generate invoice** to preview and **Print / Save PDF**. For a published or completed agreement with a positive total, choose **Email invoice**, review the saved billing address, add an optional note and select **Send invoice**. The itemized invoice is in the email body, not an attachment or payment link. The last invoice send time records Resend acceptance separately from the agreement email. Check Resend before retrying an uncertain send.

Deploy the updated `sendCustomerMail` function with `functions/charterInvoice.js` before releasing the dashboard. The function rebuilds the invoice from the saved registration and rejects a changed preview. Existing operator permissions and Resend settings apply.

Website replies include the original question and Brian’s signature. The most recent reply is saved on the inquiry. Customer follow-ups go to Brian's email inbox, not a two-way web mailbox. If sending fails, **Open in your mail app** is a prefilled fallback; those replies aren't tracked.

## Rollout checklist

Deploy **all** functions in this codebase before the frontend, including `publishCharter` (now required for new guest links), `bookingCalendar` and lesson handlers. Verify **operators** documents first. Confirm the `LEGACY_CHARTER_TIME_ZONE` Functions parameter (default `America/Tortola` for the BVI itinerary) for older records without a zone; choose the correct marina time zone when editing or creating a charter. New lesson times default to the device's zone. Verify `SITE_ORIGIN` and the SPA rewrite for private student links.

The existing rules deny browser access to `lessons`, `lessons/{id}/signedRegistrations`, `bookingState` and `calendarFeeds`. Keep these paths server-only. Signed copies retain the terms accepted at submission. The operator document stores a calendar token digest, not the URL. To run all booking tests without a live database or mail delivery:

```sh
npx -y firebase-tools@latest emulators:exec --only firestore --project demo-smart-living 'GCLOUD_PROJECT=demo-smart-living npm test --prefix functions && node tests/charter-rules.mjs'
```

1. Use the Firebase **Smart Living** project (`smart-living-d5133`, default Standard Firestore in `nam5`). Confirm the project and billing plan support second-generation Functions, Firestore triggers and Secret Manager. Use explicit `--project` flags. Do not rely on a machine's default project. For staging use a separate Firebase project and point the Vite client at it.
2. In Firebase Authentication, confirm each authorized operator's UID. In the Firestore console create `operators/<UID>` with a descriptive field such as `name`. **Document existence grants access**. Never allow browser writes to this collection. During the transition the two existing dashboard UIDs are also allowlisted directly in the rules. To revoke access during this period remove both grants. Sending mail from the dashboard requires the operator document.
3. Verify a sending domain in Resend. Set the sending API key in Secret Manager, never in `VITE_*`. Install the backend dependencies and deploy only this codebase:

   ```sh
   npm ci --prefix functions
   npm test --prefix functions
   npx -y firebase-tools@latest functions:secrets:set RESEND_API_KEY --project smart-living-d5133
   npx -y firebase-tools@latest deploy --only functions:smart-living-charters --project smart-living-d5133
   ```

   Supply `MAIL_FROM` (verified sender) and `CAPTAIN_EMAIL` (Brian's alert and reply inbox) when prompted. Set `SITE_ORIGIN` to `https://www.briankendzor.com`. For staging, set both the frontend's `VITE_SITE_ORIGIN` and backend's `SITE_ORIGIN` to the same staging HTTPS origin. Copy and preview use the public origin even on localhost. The backend regenerates the email from the saved record and rejects a mismatch with the preview, so release `functions/customerEmail.js` with both frontend and backend. The Functions CLI can persist non-secret values in `functions/.env.<project>`. Do not commit those files.
4. `charter-access.rules` is now the complete ruleset referenced by `firebase.json`. A compatibility release is live: listing registrations, reading drafts or completed registrations, and reading invitations with operator notes require operator access. The old site can still read and complete an open ID-only invitation with no answers or operator notes. Anyone with that old URL can see the prefilled details until submission. New token links require the backend. To test compatibility locally with Java 25+ use `npx -y firebase-tools@latest emulators:exec --only firestore --project demo-smart-living 'node tests/charter-rules.mjs'`.
5. Build with `npm run build` and release the frontend through the usual hosting pipeline. In staging, test with controlled addresses: send an inquiry, reply, save and reopen a draft, send a link, submit it in a private window, check the completion email, summary and invoice. Verify the link is then closed. Check Resend delivery events and Functions logs. Email acceptance is not a delivery guarantee. A failed alert never rolls back a submission. New events only; no historical email backfill.

6. After both Functions and the new frontend work, confirm the operator documents exist and retire the legacy branch in `charter-access.rules` (`legacyClient()` returns false). Update the emulator test to seed operator documents and expect all direct guest access to be denied. Retest, then publish only the rules with `npx -y firebase-tools@latest deploy --only firestore:rules --project smart-living-d5133`. Existing sent URLs will continue to work through the backend.

## Data access assumptions

* `charterInquiries`, `lessonInquiries`, `contactMessages`: anonymous create with `status: new` and server timestamp. Operators read in descending `createdAt` order, count `status in [new, attn]`, change status or delete. Only the server records `lastReply` and `repliedAt`.
* `charterRegistrations`: operators list/get drafts and agreements, set captain fields and save internal notes. New registrations use random Firestore IDs and new links have an additional token. Previous sent ID-only links remain usable until closed. The backend returns only agreement fields for an active invitation; it checks the revision, writes guest answers and completes the associated inquiry in a transaction. No client checkout, guest access to raw documents or emailed medical details.
* `operators`: console-managed allowlist. Server functions use the Admin SDK; `sendCustomerMail` checks the caller's UID and resolves the recipient from the stored record.
* Retain existing non-charter matches for `blogPosts` (published filter), `images`, `pageContent`, `headshots/main`, `slideshowImages` and `homeSlideshowImages` (ordered by `createdAt`). No new indexes are required.
