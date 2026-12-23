# Skill: LSP Debugging (Blast Radius)

Use this skill when a user reports a bug, a stack trace, or a broken feature and you need to fix it safely without breaking other parts of the app.

## The Problem with "Grep and Pray"
Traditional debugging relies on `grep` to find a filename, reading the file, guessing what broke, and writing a patch. This often fixes the symptom but breaks other pages that relied on the old behavior.

## The LSP Workflow (Surgical Precision)
When given a file and a function where a bug occurs, you MUST use LSP directives before writing any patch.

### Step 1: Run Diagnostics
If the user reports a bug, your first action should be to ask for the compiler diagnostics.
```aiscan
diagnostics path/to/broken_file.php
```
This prints the exact errors and line numbers from the LSP server (Pyright, Intelephense, etc.). If the user is working in Studio, they already see this as squiggly lines in the editor. They can click the "Copy for AI" button and paste the errors directly into the chat.

### Step 2: Find the Exact Definition
```aiscan
symbol path/to/file.php::functionName
```
This gives you the exact line and character offset of the function, even if it is deeply nested inside a class (PHP) or closure (JS).

### Step 3: Find the Callers (How did we get here?)
```aiscan
callers path/to/file.php::functionName
```
This tells you which other functions or controllers are passing data into the broken function. If the bug is `Undefined variable $data`, look at the callers to see who is failing to pass `$data`.

### Step 3: Find all References (The Blast Radius)
```aiscan
refs path/to/file.php::functionName
```
If you change the function signature, return type, or behavior, you MUST check `refs`. If you see 15 references across 5 files, a simple patch might break all 15 places. You may need to use `rename` or update all call sites in the same run.

### Step 4: Patch Safely
Now that you know the exact definition, the callers, and the blast radius, you can write a safe patch.

## Graceful Failures
If the LSP server does not support `callers` (e.g., Intelephense for PHP), it will return `(no callers)`. Do not panic. Fall back to `refs` to manually deduce who is calling the function.
