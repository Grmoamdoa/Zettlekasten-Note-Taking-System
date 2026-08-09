# Repository worktree safety

When a duplicate repository is created as a Git worktree, do all work for that task only inside the worktree repository folder. Do not modify, create, delete, or otherwise touch files in the main repository folder while working from the duplicate worktree.
