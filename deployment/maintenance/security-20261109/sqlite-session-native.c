/* Synthetic in-memory reproduction of upstream sessioncorrupt.test, commit
 * 64459c87cc702d600704fb77ee40ca1782398a52, plus legitimate changeset transfer.
 * No production database is opened. SQLite and this fixture are public domain. */
#include "sqlite3.h"
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static int conflict(void *p,int why,sqlite3_changeset_iter *it){(void)p;(void)why;(void)it;return SQLITE_CHANGESET_OMIT;}
static void sql(sqlite3 *d,const char *s){assert(sqlite3_exec(d,s,0,0,0)==SQLITE_OK);}
static void value(sqlite3 *d,const char *wanted){sqlite3_stmt *s=0;assert(sqlite3_prepare_v2(d,"SELECT v FROM t WHERE id=1",-1,&s,0)==SQLITE_OK);assert(sqlite3_step(s)==SQLITE_ROW);assert(strcmp((const char*)sqlite3_column_text(s,0),wanted)==0);assert(sqlite3_finalize(s)==SQLITE_OK);}
int main(int argc,char **argv){
 assert(argc==2);sqlite3 *a=0,*b=0;assert(sqlite3_open(":memory:",&a)==SQLITE_OK);assert(sqlite3_open(":memory:",&b)==SQLITE_OK);sql(a,"CREATE TABLE t(id INTEGER PRIMARY KEY,v TEXT)");sql(b,"CREATE TABLE t(id INTEGER PRIMARY KEY,v TEXT)");
 sqlite3_session *session=0;assert(sqlite3session_create(a,"main",&session)==SQLITE_OK);assert(sqlite3session_attach(session,"t")==SQLITE_OK);sql(a,"INSERT INTO t VALUES(1,'Fictional study notes')");int n=0;void *change=0;assert(sqlite3session_changeset(session,&n,&change)==SQLITE_OK);assert(n>0);assert(sqlite3changeset_apply(b,n,change,0,conflict,0)==SQLITE_OK);value(b,"Fictional study notes");sqlite3_free(change);sqlite3session_delete(session);sqlite3_close(a);sqlite3_close(b);
 assert(sqlite3_open(":memory:",&a)==SQLITE_OK);sql(a,"CREATE TABLE t(id INTEGER PRIMARY KEY,v TEXT);INSERT INTO t VALUES(1,'old')");
 FILE *f=fopen(argv[1],"rb");assert(f);unsigned char bytes[243];size_t len=fread(bytes,1,sizeof(bytes),f);assert(len==242&&feof(f));fclose(f);
 assert(sqlite3changeset_apply(a,(int)len,bytes,0,conflict,0)==SQLITE_OK);value(a,"new");assert(sqlite3_close(a)==SQLITE_OK);puts("SQLITE_SESSION_NORMAL_AND_CORRUPT_PASSED checks=5");return 0;
}
