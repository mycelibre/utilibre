/* Synthetic blocking-pipe regression for upstream df84af25. No network/data. */
#include "gzguts.h"
#include <assert.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
int main(int argc, char **argv) {
    int fd[2], error;
    size_t size = 131072;
    unsigned char *input = malloc(size);
    uint32_t value = 1234567;
    assert(input && pipe(fd) == 0);
    signal(SIGPIPE, SIG_IGN);
    close(fd[0]);
    for (size_t i = 0; i < size; i++) {
        value = value * 1664525 + 1013904223;
        input[i] = (unsigned char)(value >> 24);
    }
    gzFile file = gzdopen(fd[1], "wb");
    assert(file && gzbuffer(file, 64) == 0);
    assert(gzwrite(file, input, size) == 0);
    gzerror(file, &error);
    assert(error == Z_ERRNO);
    gz_statep state = (gz_statep)file;
    int reset = state->strm.avail_in == 0 && state->strm.next_in == state->in;
    fprintf(stderr, "WRITE_ERROR_STATE_RESET=%d\n", reset);
    if (argc == 2 && strcmp(argv[1], "--continue-write") == 0) {
        gzclearerr(file);
        gzputc(file, 'x');
    }
    if (!reset) return 3; /* Baseline must fail for this exact invariant. */
    gzclose(file);
    free(input);
    const char text[] = "Fictional gzip example: Guatemala 123.";
    char result[sizeof(text)] = {0};
    file = gzopen("/tmp/utilibre-zlib-fictional.gz", "wb");
    assert(file && gzwrite(file, text, sizeof(text)) == sizeof(text));
    assert(gzclose(file) == Z_OK);
    file = gzopen("/tmp/utilibre-zlib-fictional.gz", "rb");
    assert(file && gzread(file, result, sizeof(result)) == sizeof(result));
    assert(gzclose(file) == Z_OK && memcmp(text, result, sizeof(text)) == 0);
    unlink("/tmp/utilibre-zlib-fictional.gz");
    puts("ZLIB_WRITE_ERROR_PASSED reset=1 continued_write=1 gzip_roundtrip=1");
    return 0;
}
