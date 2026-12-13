#include <zstd.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void require(int ok) { if (!ok) exit(1); }
int main(void) {
    const size_t size = 2 * 1024 * 1024 + 319;
    unsigned char *input = malloc(size), *packed = malloc(ZSTD_compressBound(size)), *output = malloc(size);
    require(input && packed && output);
    for (size_t i = 0; i < size; i++) input[i] = (unsigned char)((i * 131 + i / 7919) % 251);
    ZSTD_CCtx *c = ZSTD_createCCtx(); ZSTD_DCtx *d = ZSTD_createDCtx();
    require(c && d);
    size_t n = ZSTD_compressCCtx(c, packed, ZSTD_compressBound(size), input, size, 3);
    require(!ZSTD_isError(n));
    require(ZSTD_decompressDCtx(d, output, size, packed, n) == size && !memcmp(input, output, size));
    require(!ZSTD_isError(ZSTD_DCtx_reset(d, ZSTD_reset_session_only)));
    ZSTD_inBuffer in = {packed, n, 0}; size_t decoded = 0, remaining = 1;
    while (remaining) {
        ZSTD_outBuffer out = {output + decoded, size - decoded > 8191 ? 8191 : size - decoded, 0};
        remaining = ZSTD_decompressStream(d, &out, &in);
        require(!ZSTD_isError(remaining)); decoded += out.pos;
        require(!remaining || out.pos || in.pos < in.size);
    }
    require(decoded == size && in.pos == n && !memcmp(input, output, size));
    require(ZSTD_isError(ZSTD_decompressDCtx(d, output, size, packed, n - 1)));
    require(ZSTD_isError(ZSTD_decompressDCtx(d, output, size, "invalid frame", 13)));
    require(ZSTD_decompressDCtx(d, output, size, packed, n) == size && !memcmp(input, output, size));
    n = ZSTD_compress_usingDict(c, packed, ZSTD_compressBound(size), input, size, input, 8192, 5);
    require(!ZSTD_isError(n));
    require(ZSTD_decompress_usingDict(d, output, size, packed, n, input, 8192) == size && !memcmp(input, output, size));
    n = ZSTD_compressCCtx(c, packed, ZSTD_compressBound(size), input, 0, 1);
    require(!ZSTD_isError(n) && ZSTD_decompressDCtx(d, output, size, packed, n) == 0);
    ZSTD_freeCCtx(c); ZSTD_freeDCtx(d); free(input); free(packed); free(output);
    puts("ZSTD_NATIVE_PASSED roundtrip-stream-reuse-dictionary-truncated-invalid-empty");
    return 0;
}
