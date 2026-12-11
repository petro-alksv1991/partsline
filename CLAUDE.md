@.cursor/rules/common-instruction.mdc
@.cursor/rules/env-instruction.mdc    
@.cursor/rules/env.mdc


# Залальні правилі
partslime - це веб додаток написаний на (Next.js presma orm, postgress)
partsline-mobile - це додаток на React Native.

https://github.com/petro-alksv1991/partsline/tree/claude-dev - це гілка для веб додатку (partslime). Сюди ти можеш комітити зміни.
https://github.com/petro-alksv1991/partsline-mobile/tree/claude-dev - це гілка для додатку на React Native. Сюди ти можеш комітити зміни.

# Правила для gitHub 
- Зміни ти можеш комітити в гілки веб додатку (partslime) і додатку на React Native (partsline-mobile). Описані вище. Всі інші гілки не чіпай. Не проводь з ними ніяких дій.

# Rules & Token Discipline
- Do NOT create new test files or broad test suites unless explicitly requested in the prompt.
- When fixing a bug or feature, run ONLY the targeted test file or single command relevant to the change. Never run full repo test suites or build logs unless asked.
- Do NOT enter long fix-test-fix loops: after 2 failed attempts on the same issue, stop and report the exact error instead of rewriting more code/tests.
- Keep responses concise; report only changed files, key diffs, and exact verification commands.
