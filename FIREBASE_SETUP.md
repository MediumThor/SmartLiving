# Firebase Setup Guide

## Step 1: Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" or select an existing project
3. Follow the setup wizard

## Step 2: Enable Authentication

1. In Firebase Console, go to **Authentication** > **Get Started**
2. Enable **Email/Password** authentication
3. (Optional) Enable **Google** sign-in provider

## Step 3: Create Firestore Database

1. Go to **Firestore Database** > **Create database**
2. Start in **production mode** (we'll set up security rules)
3. Choose a location for your database

## Step 4: Set Up Security Rules

The full ruleset is in [charter-access.rules](charter-access.rules), configured in `firebase.json`. See [the rollout guide](CHARTER_SETUP.md) for the operator allowlist, local tests and legacy guest-link cutover. Do not restore the former blanket registration permissions or copy the production UID allowlist into a different project.

## Step 5: Get Configuration

1. Go to **Project Settings** (gear icon) > **General**
2. Scroll to "Your apps" section
3. Click the web icon (`</>`) to add a web app
4. Copy the configuration values

## Step 6: Set Environment Variables

Create a `.env` file in the root directory:

```env
VITE_FIREBASE_API_KEY=your-api-key-here
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=your-app-id
```

## Step 7: Create Admin User

1. Go to **Authentication** > **Users**
2. Click "Add user"
3. Enter email and password for your admin account
4. Save the credentials securely

## Step 8: Install Dependencies

```bash
npm install
```

## Security Features

- ✅ Email/Password authentication
- ✅ Google Sign-in (optional)
- ✅ Protected admin routes
- ✅ Firestore security rules
- ✅ Input validation
- ✅ Only published posts visible to public

## Collections Structure

- `blogPosts` - Blog posts (title, content, excerpt, published, etc.)
- `images` - Image library (url, name, uploadedAt, etc.)
- `pageContent` - Page text content (heroTitle, section1Title, etc.)
- `charterInquiries` - Public charter inquiries from customers
- `charterRegistrations` - Charter registration forms (lockedFields, guestData, status)
- `contactMessages` - General contact form submissions
- `lessonInquiries` - Lesson inquiry form submissions
- `slideshowImages` - Images for Charters page slideshow
- `homeSlideshowImages` - Images for Home page slideshow
- `headshots` - Headshot images for About Me page

## Access Admin Panel

1. Navigate to `/admin`
2. Sign in with your admin credentials
3. Use **Photos** to add, replace or remove a photo, or select Blog posts, Charters, Lessons or Contact messages.

### Photo uploads

Choose a photo up to 50 MB, then select **Crop photo** to adjust the framing.
**Apply crop** updates the preview only. **Use original** restores the full frame
until you save. The browser converts uploads (including HEIC/HEIF and TIFF) to
still images up to 3200 pixels on the longest side and 10 MiB for storage.
For camera RAW files, export a JPEG first.

**Image link** and **Use existing** keep the original URL. Each placement saves
its own optional `crop` map (percentage selection, shape and aspect ratio) in
Firestore. Reopen the photo to adjust the crop or choose **Use original** and
save to clear it. No Storage upload is needed. The source must stay publicly
accessible, and copying its link shares the full image, not just the visible area.

For local files, cropping happens before upload. Only the selected area is sent.
Before the first direct upload:

1. In [Firebase Storage](https://console.firebase.google.com/project/smart-living-d5133/storage),
   select **Get started**, choose the bucket region and start in **Production mode**.
   A bucket name in the web config alone does not provision the bucket. Verify that
   `VITE_FIREBASE_STORAGE_BUCKET` matches the created bucket name (without `gs://`).
2. Check that the two photo admins' Firebase Authentication UIDs match
   `isPhotoAdmin()` in `storage.rules`. Storage checks these UIDs directly.
   Adding or removing an `operators/<UID>` Firestore document does **not** change
   photo access. When revoking access, remove the UID from `storage.rules` and
   publish that change as well as revoking dashboard access.
3. Review `storage.rules` and publish it in the Storage **Rules** tab or run
   `npx -y firebase-tools@latest deploy --only storage --project smart-living-d5133`.
   These rules allow photo admin uploads up to 10 MiB (JPEG, PNG, WebP or AVIF)
   under `site-photos/`, without listing or overwriting files.

**Saved photos** does not place the photo on a page. These are website assets,
not private storage: anyone with the download link can view them. To check setup,
upload a test image to Saved photos and verify its preview and copied link.
Removing or replacing a placement deliberately keeps the original file so other
slideshows and blog posts using the link continue working.

