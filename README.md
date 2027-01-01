# PF-gut

**gut** is version control for developing **Promise First**: what must be true is written down first, as plain sentences with a check each, and only then somebody builds. gut checks a change against those locked promises, then lands it on a day branch. It works on top of git, and is made for work in which several coding agents change one repository at the same time.

- A **promise** is a test whose name is one plain sentence that must be true for the person who uses the program. Whoever builds may run promises, and may not change them.
- Each agent gets a **place**: a folder of its own with the files its role may see.
- `gut try` asks only the promises that a change can touch. `gut land` joins the change with what landed meanwhile, asks again and lands it.
- `gut help` names every command.

**Early and unfinished.** We use it every day on our own code; nothing here is settled, and words and settings change without notice.

**No licence yet.** You may read this code here; there is no permission to use, copy, change or distribute it ([LICENSE](LICENSE)).

## Trying it

Node 22 or later, no packages at run time. The tests need two:

    pnpm install --frozen-lockfile
    node --test test/land.test.mjs
