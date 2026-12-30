# Media uploads

Use **Upload** in Media, **Upload from device** in Import files or **Add media** in the composer. Composer uploads go into the draft’s client library and attach to the draft. A channel override changes only that channel. A cover or photo gallery accepts images. Choose a video before adding photos.

JPG, PNG, WebP, MP4 and WebM files can be up to 25 MB each. The browser keeps images up to 1.5 MB unchanged. It resizes larger still images proportionally to at most 3,200 pixels on the long edge and compresses them to fit. JPEG stays JPEG. PNG and WebP use an encoding that preserves transparency. Export oversized animations as video to keep all frames. The original on your device stays unchanged.

Cancel stops an active transfer. Retry reuses the selected file. The library can retry a failed save without uploading the file again. Uploading the same bytes to the same client keeps the existing item, including its name, folder, tags, pin and alt text.

## Organize and reuse files

Use **Organize** to move several files or add tags. Each selection belongs to one workspace. Leave the folder blank to keep existing folders. Choose **Remove from folders** to move files to the library root. If a file would exceed 20 tags, the entire selection stays unchanged.

In **Brand kit**, open **Templates**. Start with a blank text post or reuse a post’s format, copy, destinations and images. Put variable details in braces, such as `{location}`. Save changes to the kit. **Use template** asks for each field once and opens an independent draft. Editing or deleting a template leaves existing drafts alone.

An admin can lock the brand name, first palette color and optional logo on the first image. Outstand saves those choices with the template. Using it generates a square image in **Brand graphics**. The branding becomes part of that image. The author can replace the whole image in the draft. The original file stays intact.

## Storage contract

`POST /api/media?workspaceId=…` accepts raw file bytes and their media type. The server checks the streamed byte count and file signature independently of browser checks. Its limits are 1.5 MB per stored image and 25 MB per video. A key derived from the organization, workspace, content and extension keeps retries local to one client. The blob, access record and video chunks are written together. The returned `src` identifies the file. The organization save records the library metadata separately.

An interrupted request may reach storage before cancellation. It cannot attach a file to the draft after cancellation. Retrying the same bytes reuses the stored file.
