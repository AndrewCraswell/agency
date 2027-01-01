#include <node_api.h>
#include <png.h>
#include <stdlib.h>
#include <string.h>
#include <webp/encode.h>

// Only the compressed input crosses the thread boundary. No JS buffer can
// be detached or changed while libpng is reading it.
typedef struct {
  napi_async_work work;
  napi_deferred deferred;
  WebPMemoryWriter output;
  WebPConfig config;
  int success;
  size_t length;
  unsigned char input[];
} Encoding;

typedef struct {
  const unsigned char *next;
  size_t remaining;
} PngInput;

static void read_bytes(png_structp reader, png_bytep dest, size_t count) {
  PngInput *input = png_get_io_ptr(reader);
  if (count > input->remaining) png_error(reader, "Truncated PNG");
  memcpy(dest, input->next, count);
  input->next += count;
  input->remaining -= count;
}

// The simplified libpng API applies gamma correction. Read samples exactly
// as the comparator does, without changing colors based on profile metadata.
static int read_pixels(Encoding *job, WebPPicture *picture, unsigned char **pixels) {
  png_structp reader = png_create_read_struct(PNG_LIBPNG_VER_STRING, NULL, NULL, NULL);
  if (!reader) return 0;
  png_infop info = png_create_info_struct(reader);
  if (!info || setjmp(png_jmpbuf(reader))) {
    png_destroy_read_struct(&reader, &info, NULL);
    return 0;
  }

  PngInput input = { job->input, job->length };
  png_set_read_fn(reader, &input, read_bytes);
  png_set_user_limits(reader, WEBP_MAX_DIMENSION, WEBP_MAX_DIMENSION);
  png_read_info(reader, info);
  picture->width = png_get_image_width(reader, info);
  picture->height = png_get_image_height(reader, info);

  png_set_expand(reader);
  png_set_scale_16(reader);
  png_set_gray_to_rgb(reader);
  png_set_add_alpha(reader, 255, PNG_FILLER_AFTER);
  const int passes = png_set_interlace_handling(reader);
  png_read_update_info(reader, info);

  const size_t stride = (size_t)picture->width * 4;
  if (png_get_rowbytes(reader, info) != stride) png_error(reader, "Expected RGBA pixels");
  *pixels = calloc(picture->height, stride);
  if (!*pixels) png_error(reader, "Cannot allocate PNG pixels");
  for (int pass = 0; pass < passes; pass++) {
    for (int y = 0; y < picture->height; y++) {
      png_read_row(reader, *pixels + y * stride, NULL);
    }
  }
  png_read_end(reader, NULL);
  png_destroy_read_struct(&reader, &info, NULL);
  return 1;
}

static void encode(napi_env env, void *data) {
  Encoding *job = data;
  WebPPicture picture;
  unsigned char *pixels = NULL;

  if (!WebPPictureInit(&picture)) return;
  picture.use_argb = 1;
  picture.writer = WebPMemoryWrite;
  picture.custom_ptr = &job->output;
  const int imported = read_pixels(job, &picture, &pixels) &&
    WebPPictureImportRGBA(&picture, pixels, picture.width * 4);
  free(pixels);
  job->success = imported && WebPEncode(&job->config, &picture);
  WebPPictureFree(&picture);
}

static void complete(napi_env env, napi_status status, void *data) {
  Encoding *job = data;
  napi_value result, message;
  if (status == napi_ok && job->success &&
      napi_create_buffer_copy(env, job->output.size, job->output.mem, NULL, &result) == napi_ok) {
    napi_resolve_deferred(env, job->deferred, result);
  } else {
    napi_create_string_utf8(env, "Cannot encode the PNG baseline as WebP.", NAPI_AUTO_LENGTH, &message);
    napi_create_error(env, NULL, message, &result);
    napi_reject_deferred(env, job->deferred, result);
  }
  WebPMemoryWriterClear(&job->output);
  napi_delete_async_work(env, job->work);
  free(job);
}

static napi_value start(napi_env env, napi_callback_info info) {
  napi_value args[3], promise, name;
  size_t argc = 3, length;
  void *input;
  int32_t quality, effort;
  WebPConfig config;
  if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok || argc != 3 ||
      napi_get_buffer_info(env, args[0], &input, &length) != napi_ok ||
      length == 0 || length > SIZE_MAX - sizeof(Encoding) ||
      napi_get_value_int32(env, args[1], &quality) != napi_ok ||
      napi_get_value_int32(env, args[2], &effort) != napi_ok || !WebPConfigInit(&config)) {
    napi_throw_type_error(env, NULL, "Expected a PNG, WebP quality and effort.");
    return NULL;
  }

  config.lossless = 1;
  config.exact = 1;
  config.quality = quality;
  config.method = effort;
  if (!WebPValidateConfig(&config)) {
    napi_throw_range_error(env, NULL, "Invalid WebP settings.");
    return NULL;
  }

  Encoding *job = calloc(1, sizeof(Encoding) + length);
  if (!job) {
    napi_throw_error(env, NULL, "Cannot allocate memory for the PNG baseline.");
    return NULL;
  }
  job->config = config;
  job->length = length;
  memcpy(job->input, input, length);
  WebPMemoryWriterInit(&job->output);

  if (napi_create_string_utf8(env, "encodeBaseline", NAPI_AUTO_LENGTH, &name) != napi_ok ||
      napi_create_promise(env, &job->deferred, &promise) != napi_ok ||
      napi_create_async_work(env, NULL, name, encode, complete, job, &job->work) != napi_ok ||
      napi_queue_async_work(env, job->work) != napi_ok) {
    if (job->work) napi_delete_async_work(env, job->work);
    free(job);
    napi_throw_error(env, NULL, "Cannot start the WebP encoder.");
    return NULL;
  }
  return promise;
}

NAPI_MODULE_INIT() {
  napi_value fn;
  if (napi_create_function(env, "encode", NAPI_AUTO_LENGTH, start, NULL, &fn) != napi_ok) return NULL;
  return fn;
}
