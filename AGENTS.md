
## Scratch space and resources
- /tmp and /dev/shm on this VM are RAM. Never put build trees, caches or extracted sources there.
- Use /var/tmp/codex/<task>-<date>/ for all scratch and delete it when the task is done.
- Put Go, npm and Trivy caches under /var/tmp/codex too.
- Run at most one heavy compile or image build at a time; check `free -g` first and keep at least 8 GB available.

## Public communications
Use verified, completed work. Each item should help a reader on its own.
Check sources, limitations, link previews and the owner’s current publishing
instructions before preparing copy and again before publication. Preserve
existing approval requirements.
