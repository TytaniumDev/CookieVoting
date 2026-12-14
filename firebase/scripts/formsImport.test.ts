import { describe, expect, it } from 'vitest'
import { buildImport, parseCsv, parseFormPage } from './formsImport.ts'

// The parts of a form's public page that matter: its data blob and its photos.
const data = [
  null,
  [
    null,
    [
      [1, 'Stars', null, 2, [[11, [['A'], ['B']]]]],
      [2, 'A picture', null, 11, null],
      [3, 'Cats', null, 2, [[12, [['1'], ['2'], ['3']]]]],
      [4, 'Favourite overall?', null, 0, [[13, null]]],
    ],
  ],
  null,
  'Cookie Contest 2024',
]
const html = `<script>var FB_PUBLIC_LOAD_DATA_ = ${JSON.stringify(data)};</script>
<img src="https://docs.google.com/forms-images-rt/one?a=1&amp;b=2"><img src="https://docs.google.com/forms-images-rt/two">`

describe('parseFormPage', () => {
  it('reads the title, answerable questions and photos', () => {
    expect(parseFormPage(html)).toEqual({
      title: 'Cookie Contest 2024',
      questions: [
        { title: 'Stars', options: ['A', 'B'] },
        { title: 'Cats', options: ['1', '2', '3'] },
        { title: 'Favourite overall?', options: [] },
      ],
      imageUrls: [
        'https://docs.google.com/forms-images-rt/one?a=1&b=2',
        'https://docs.google.com/forms-images-rt/two',
      ],
    })
  })
})

describe('parseCsv', () => {
  it('handles quoted commas, quotes, newlines and CRLF', () => {
    expect(parseCsv('a,"b, c","say ""hi""\nthere"\r\n1,2,3\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"\nthere'],
      ['1', '2', '3'],
    ])
  })
})

describe('buildImport', () => {
  const csv = parseCsv(
    [
      'Timestamp,Stars,Cats,Favourite overall?',
      '2024/12/21 3:41:12 PM MST,B,3,"Cats, #3"',
      '2024/12/21 3:30:00 PM MST,,2,',
    ].join('\n'),
  )

  it('makes a category per photo question and keeps each response’s picks', () => {
    const file = buildImport(parseFormPage(html), csv, ['data:a', 'data:b'], ['', 'Kitties'])
    expect(file).toEqual({
      version: 1,
      name: 'Cookie Contest 2024',
      heldAt: new Date('2024/12/21 3:30:00 PM MST').toISOString(),
      categories: [
        { name: 'Stars', labels: ['A', 'B'], photo: 'data:a' },
        { name: 'Kitties', labels: ['1', '2', '3'], photo: 'data:b' },
      ],
      responses: [
        ['B', '3'],
        [null, '2'],
      ],
    })
  })

  it('refuses a form whose photos don’t match its questions', () => {
    expect(() => buildImport(parseFormPage(html), csv, ['data:a'])).toThrow(/2 choice questions/)
  })
})
