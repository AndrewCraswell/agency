#include <node_api.h>
#include <stdint.h>
#include <webp/decode.h>

// The caller already runs on a comparison thread. Decode straight into Node's
// buffer so no intermediate image or second copy of the pixels is needed.
static napi_value decode(napi_env env, napi_callback_info info) {
  napi_value input, output;
  size_t argc = 1, length;
  void *source, *pixels;
  int width, height;

  if (napi_get_cb_info(env, info, &argc, &input, NULL, NULL) != napi_ok ||
      argc != 1 || napi_get_buffer_info(env, input, &source, &length) != napi_ok ||
      !WebPGetInfo(source, length, &width, &height) ||
      width <= 0 || height <= 0 || width > 16383 || height > 16383) {
    napi_throw_error(env, NULL, "Invalid WebP dimensions.");
    return NULL;
  }

  const size_t bytes = (size_t)width * height * 4;
  if (napi_create_buffer(env, bytes, &pixels, &output) != napi_ok ||
      !WebPDecodeRGBAInto(source, length, pixels, bytes, width * 4)) {
    napi_throw_error(env, NULL, "Cannot decode the WebP baseline.");
    return NULL;
  }
  return output;
}

NAPI_MODULE_INIT() {
  napi_value fn;
  if (napi_create_function(env, "decode", NAPI_AUTO_LENGTH, decode, NULL, &fn) != napi_ok) {
    return NULL;
  }
  return fn;
}
