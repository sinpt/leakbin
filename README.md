# leakbin

## Profiles, rewards and media

The profile editor uses the `profile_bio` and `profile_avatar` columns.
Apply `profile-media-migration.sql` to the existing database before using
this version. The migration only adds those two columns.

Each like received on a post counts as one point for its author.
Posts can include up to three image, audio or video files, each up to 2 MB.
Media is embedded in the post's existing content field, so it increases
database storage usage. Avatars are limited to 512 KB.

The email verification / login redirect is unchanged in this update.


## View counter

Apply `views-migration.sql` to the existing database before using the
updated view counter. Opening a paste records one view, including reloads.
The database increments the count in one operation.
The function uses the database's existing access rules; recording may fail
if the current account cannot update the post.


## View deduplication in the same browser

The client remembers each account/post pair in browser storage after a
successful view. Reloading the post in that browser does not add another
view. A different browser or device, or cleared browser storage, can count
again. This is not a global unique-account count.

The original `views-migration.sql` is required for the counter. No new
view-history table is used.


## Profile appearance

Open Profile from the navigation bar to customize your picture, frame,
name color, glow, bio and MP3. Profiles can also be opened from Users or
the author name on a post. Audio plays when the visitor presses play.

Apply profile-media-migration.sql and profile-style-migration.sql to the
existing database before saving customized profiles. Images are limited
to 512 KB and MP3 files to 10 MB. Media is stored as data in profile
columns and increases database storage usage.


## Cosmetic purchases

Apply cosmetics-migration.sql after the existing profile and views
migrations. Each recorded view earns 5 points and each current like earns
10 points for the post author. Purchased cosmetics are permanent and their
prices are deducted from the balance. Removing a like reduces earnings.
Cat Ears costs 100 points, Rabbit Ears 100, and colors 15. Glowing name is no longer for sale.
White, no frame and no glow are free. Existing paid styles must be purchased
before saving them again. Purchases require the database migration.


The Shop page lists permanent upgrades and purchases them individually.
Owned items can be equipped on the Profile page. The existing
cosmetics-migration.sql is required for purchases.


The Shop also offers golden sparks, red embers and purple stars for
60 points each. Equip one animated particle effect on the Profile page.
If you previously applied cosmetics-migration.sql, apply the updated
version again to add the new shop prices. Reduced-motion preferences
disable the particle animation.


## Admin panel

The Admin page manages the shared Discord invite, home announcement and
Shop message. The primary admin profile stores these settings.
The combined site-admin-migration.sql adds the profile fields, Shop
purchase function and shared settings used by this version. Apply it
to an existing Supabase project before deploying.
