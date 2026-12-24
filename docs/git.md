# Git checkpoints

Codex and Neon should run the checkpoint command after each verified task as specified in [AGENTS.md](../AGENTS.md). This is an agent instruction. It does not run a background service or commit files on save. The executing terminal needs Git write access and GitHub connectivity.

Run from the repository root in PowerShell. Review git status and the diff first. Run relevant tests. Keep local recordings, secrets and raw models outside the changeset.

For the original main checkout at 4919002 only, inspect all untracked files before the first import. The initial mode groups existing project files into four commits and pushes main. It includes the web project, CI workflow, tools and documentation.

~~~powershell
git status --short --untracked-files=all
node scripts/checkpoint.mjs --initial
~~~

For later work, supply a message and the exact repository-relative files, with forward slashes. Include the corresponding log and tests. The script commits and pushes the active branch without force and checks the remote commit ID. It refuses a pre-existing staged changeset.

~~~powershell
node scripts/checkpoint.mjs "docs: update project guide" README.md
~~~

If a push fails after local commits succeed, use the retry command after restoring connectivity or resolving divergence. Inspect the remote history before integrating changes. Never force-push shared history.

~~~powershell
node scripts/checkpoint.mjs --push
git status -sb
git log --oneline -8
~~~

To undo a shared change, inspect git show for the chosen commit, then use git revert with its ID. Run checks and use the retry command to sync the new revert commit. The initial import records the existing code as a baseline. It cannot recreate earlier uncommitted versions.
