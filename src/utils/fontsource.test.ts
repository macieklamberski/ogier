import { afterEach, describe, expect, it } from 'bun:test'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { t } from 'trousse'
import locales from '../locales.json' with { type: 'json' }
import type { LoadFamily } from './fonts.js'
import { loadFontsourceFamily } from './fontsource.js'

describe('loadFontsourceFamily', () => {
  const initialDir = process.cwd()

  // Installs a family that ships only the given files, and runs from the project that has it.
  const installFamily = async (family: string, files: Array<string>) => {
    const dir = await mkdtemp(join(tmpdir(), 'ogier-'))
    const packageDir = join(dir, 'node_modules', '@fontsource', family)

    await mkdir(join(packageDir, 'files'), { recursive: true })
    await writeFile(join(packageDir, 'package.json'), `{"name":"@fontsource/${family}"}`)

    for (const file of files) {
      await writeFile(join(packageDir, 'files', file), file)
    }

    process.chdir(dir)
  }

  afterEach(() => process.chdir(initialDir))

  it('should load every weight of every subset under a name per subset', async () => {
    const expected: Awaited<ReturnType<LoadFamily>> = {
      fonts: [
        { name: 'title-latin', weight: 400, data: expect.any(Buffer) },
        { name: 'title-latin', weight: 700, data: expect.any(Buffer) },
        { name: 'title-latin-ext', weight: 400, data: expect.any(Buffer) },
        { name: 'title-latin-ext', weight: 700, data: expect.any(Buffer) },
      ],
      family: 'title-latin, title-latin-ext',
    }

    expect(await loadFontsourceFamily('title', 'inter', [400, 700])).toEqual(expected)
  })

  it('should load the lighter weight when two are equally near', async () => {
    await installFamily('example-sans', [
      'example-sans-latin-400-normal.woff',
      'example-sans-latin-600-normal.woff',
    ])

    const expected: Awaited<ReturnType<LoadFamily>> = {
      fonts: [
        {
          name: 'label-latin',
          weight: 400,
          data: Buffer.from('example-sans-latin-400-normal.woff'),
        },
      ],
      family: 'label-latin',
    }

    expect(await loadFontsourceFamily('label', 'example-sans', [500])).toEqual(expected)
  })

  it('should load a file once when two weights fall back to it', async () => {
    await installFamily('example-mono', ['example-mono-latin-400-normal.woff'])

    const expected: Awaited<ReturnType<LoadFamily>> = {
      fonts: [
        {
          name: 'label-latin',
          weight: 400,
          data: Buffer.from('example-mono-latin-400-normal.woff'),
        },
      ],
      family: 'label-latin',
    }

    expect(await loadFontsourceFamily('label', 'example-mono', [400, 500])).toEqual(expected)
  })

  it('should load the WOFF2 file of a family that ships no WOFF', async () => {
    await installFamily('example-serif', ['example-serif-latin-400-normal.woff2'])

    const expected: Awaited<ReturnType<LoadFamily>> = {
      fonts: [
        {
          name: 'title-latin',
          weight: 400,
          data: Buffer.from('example-serif-latin-400-normal.woff2'),
        },
      ],
      family: 'title-latin',
    }

    expect(await loadFontsourceFamily('title', 'example-serif', [400])).toEqual(expected)
  })

  it('should load the WOFF file of a family that ships both formats', async () => {
    await installFamily('example-slab', [
      'example-slab-latin-400-normal.woff',
      'example-slab-latin-400-normal.woff2',
    ])

    const expected: Awaited<ReturnType<LoadFamily>> = {
      fonts: [
        {
          name: 'title-latin',
          weight: 400,
          data: Buffer.from('example-slab-latin-400-normal.woff'),
        },
      ],
      family: 'title-latin',
    }

    expect(await loadFontsourceFamily('title', 'example-slab', [400])).toEqual(expected)
  })

  it('should throw with the install command when the family is not installed', () => {
    const throwing = () => loadFontsourceFamily('title', 'roboto', [400])

    expect(throwing()).rejects.toThrow(t(locales.errors.fontNotInstalled, { family: 'roboto' }))
  })
})
