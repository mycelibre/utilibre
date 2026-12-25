<?php
// Consistent native SQLite snapshot streamed directly to encryption.
// No plaintext backup remains in the service directory on normal completion.
if (getenv('DATABASE_URL') !== 'sqlite:////app/data/db/wallabag.sqlite') throw new RuntimeException('Unexpected database');
$lock = fopen('/app/data/db/.backup.lock', 'c');
if (!flock($lock, LOCK_EX | LOCK_NB)) throw new RuntimeException('Another Wallabag snapshot is running');
$target = tempnam('/app/data/db', '.snapshot-');
unlink($target);
try {
    $db = new PDO('sqlite:/app/data/db/wallabag.sqlite');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->exec('PRAGMA busy_timeout=5000');
    $db->exec('VACUUM INTO '.$db->quote($target));
    $db = new PDO('sqlite:'.$target);
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    if ($db->query('PRAGMA integrity_check')->fetchColumn() !== 'ok' ||
        !$db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='wallabag_user'")->fetchColumn() ||
        (int)$db->query('SELECT count(*) FROM wallabag_user')->fetchColumn() < 1) {
        throw new RuntimeException('Invalid Wallabag database');
    }
    $db = null;
    $size = filesize($target);
    if (!$size || readfile($target) !== $size) throw new RuntimeException('Snapshot stream failed');
} finally {
    if (file_exists($target)) unlink($target);
    flock($lock, LOCK_UN); fclose($lock);
}
