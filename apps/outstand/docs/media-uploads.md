# Media uploads

Use **Upload** in Media, **Upload from device** in Import files or **Add media** in the composer. Composer uploads go into the draft’s client library and attach to the draft. A channel override changes only that channel. A cover or photo gallery accepts images. Choose a video before adding photos.

JPG, PNG, WebP, MP4 and WebM files can be up to 25 MB each. The browser keeps images up to 1.5 MB unchanged. It resizes larger still images proportionally to at most 3,200 pixels on the long edge and compresses them to fit. JPEG stays JPEG. PNG and WebP use an encoding that preserves transparency. Export oversized animations as video to keep all frames. The original on your device stays unchanged.

Cancel stops an active transfer. Retry reuses the selected file. The library can retry a failed save without uploading the file again. Uploading the same bytes to the same client keeps the existing item, including its name, folder, tags, pin and alt text.

## Import and refresh local files

Open **Media** and choose **Import files**. In the local sandbox, owners, admins and editors can browse Google Drive or Google Photos, open a Dropbox folder, or connect a test source for OneDrive, Canva or Figma. The picker uses local copies. It never signs in to a provider or sends files to a cloud account.

Choose **Add files** for photos, videos or exported designs. For Drive, Dropbox and OneDrive, **Add folder** reads files from a synced folder on this device. The picker saves the source names, relative folders and files for this workspace. Search by file or folder, select the items you need and choose **Import**. Only selected items appear in the media library.

Filter the library by source, or search for a provider or original filename. Open a file and choose **View source** to see the current version. Use **Update source** and choose a revised file, or add the synced folder again. **Reimport** saves the new version as a separate library item. Review the copied alt text, folder and tags. Existing drafts, posts, templates and reports still use the previous file. An unchanged source version can only be imported once.

## Edit photos

Choose **Edit image** in the media menu or **Edit media** in a post. **Quick edits** offers a centered square crop, a brighter exposure, warm tones and black and white for photos and videos. Use **Undo** and **Redo** to compare edits. Open **Crop** to rotate, flip and adjust a photo’s framing. Zoom in to move an image along an edge that already fits the frame. Use **Adjust** for brightness, contrast and saturation. Add a filter, text or a sticker and check its size and position. The preview and export use the same framing and effects.

Each photo has its own undo history while the editor stays open. Use Ctrl+Z or Command+Z to undo and add Shift to redo. **Save changes** applies all edited photos to the draft. **Apply to this photo** keeps only the selected photo’s changes. The editor creates JPEG copies and leaves the original files and saved post unchanged. Save the draft to keep its new attachments.

## Organize and reuse files

Use **Organize** to move several files or add tags. Each selection belongs to one workspace. Leave the folder blank to keep existing folders. Choose **Remove from folders** to move files to the library root. If a file would exceed 20 tags, the entire selection stays unchanged.

In **Brand kit**, open **Templates**. Start with a blank text post or reuse a post’s format, copy, destinations and images. Put variable details in braces, such as `{location}`. Save changes to the kit. **Use template** asks for each field once and opens an independent draft. Editing or deleting a template leaves existing drafts alone.

An admin can lock the brand name, first palette color and optional logo on the first image. Outstand saves those choices with the template. Using it generates a square image in **Brand graphics**. The branding becomes part of that image. The author can replace the whole image in the draft. The original file stays intact.

## Storage contract

`POST /api/media?workspaceId=…` accepts raw file bytes and their media type. The server checks the streamed byte count and file signature independently of browser checks. Its limits are 1.5 MB per stored image and 25 MB per video. A key derived from the organization, workspace, content and extension keeps retries local to one client. The blob, access record and video chunks are written together. The returned `src` identifies the file. The organization save records the library metadata separately.

An interrupted request may reach storage before cancellation. It cannot attach a file to the draft after cancellation. Retrying the same bytes reuses the stored file.
