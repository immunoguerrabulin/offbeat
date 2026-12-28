// Assemble the self-contained authoring page, example game and printable guide.
// The shared pieces live in kit-lib.ts so lesson packs build the same game.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildKit, read } from './kit-lib'

const output = 'teacher-kit'
const example = read('classroom/example.txt').trimEnd()
const kit = await buildKit(example)
mkdirSync(output, { recursive: true })
const write = (name: string, text: string) => writeFileSync(join(output, name), text)
write('Offbeat Teacher Kit.html', kit.editor)
write('Sample game.html', kit.sample)
write('example.txt', example + '\n')
write('Teacher Guide.html', kit.guide)
console.log('Teacher kit, example lesson, student game and printable guide written to ' + output + '/')
