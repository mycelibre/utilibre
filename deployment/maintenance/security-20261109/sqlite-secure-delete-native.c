/* In-memory SQLite upstream fts5corruptB.test 4.0/4.1 reproduction. */
#include "sqlite3.h"
#include <assert.h>
#include <stdio.h>
int main(int argc,char **argv){
 assert(argc==2);sqlite3 *d=0;assert(sqlite3_open(":memory:",&d)==SQLITE_OK);
 assert(sqlite3_exec(d,"CREATE VIRTUAL TABLE q USING fts5(v);INSERT INTO q VALUES('fictional notes');INSERT INTO q(q,rank) VALUES('secure-delete',1);DELETE FROM q;",0,0,0)==SQLITE_OK);
 FILE *f=fopen(argv[1],"rb");assert(f);unsigned char *b=sqlite3_malloc(5120);assert(b);assert(fread(b,1,5120,f)==5120);assert(fgetc(f)==EOF);fclose(f);
 assert(sqlite3_deserialize(d,"main",b,5120,5120,SQLITE_DESERIALIZE_FREEONCLOSE)==SQLITE_OK);
 int rc=sqlite3_exec(d,"DELETE FROM t WHERE rowid=1",0,0,0);assert((rc&0xff)==SQLITE_CORRUPT);assert(sqlite3_close(d)==SQLITE_OK);puts("SQLITE_SECURE_DELETE_NORMAL_AND_CORRUPT_PASSED checks=3");return 0;
}
