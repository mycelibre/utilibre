// Both host timers use the Debian GNU tar from the service checkout's host.
export const tarExecutable = '/usr/bin/tar';

// Linux stores numeric named entries and directory defaults in these two xattrs.
// Keep the existing archive policy for all other xattrs and SELinux labels.
export const aclTarOptions = Object.freeze([
  '--no-acls',
  '--no-selinux',
  '--xattrs',
  '--xattrs-include=system.posix_acl_access',
  '--xattrs-include=system.posix_acl_default',
]);
