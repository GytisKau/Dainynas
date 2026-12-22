import { useLayoutEffect, useRef, useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { filters, fields, parse, type Kind, type Suggestion } from './query.ts'
import { paths } from './routes.ts'

type Props = { kind: Kind, q: string, change: (value: string) => void, suggestions: Suggestion[] }
const placeholders = { songs: 'Ieškoti dainų…', performers: 'Ieškoti pateikėjų…', albums: 'Ieškoti albumų…' }

export function SearchBox({ kind, q, change, suggestions }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'closed' | 'suggest' | 'filters'>('closed')
  const [active, setActive] = useState(-1)
  const tokens = parse(q)
  const selected = tokens.filter(t => t.field && filters[kind].includes(t.field) && t.value)
  const options = mode === 'filters' ? filters[kind].map(k => ({
    label: k + ':', hint: fields[k], value: (q.trim() ? q.trim() + ' ' : '') + k + ':',
  })) : suggestions
  const open = mode !== 'closed' && options.length > 0
  useLayoutEffect(() => {
    if (open && active >= 0) document.getElementById('choice' + active)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])
  function edit(value: string) {
    setActive(-1)
    change(value)
    setMode(value && !value.endsWith(' ') ? 'suggest' : 'closed')
  }
  function select(index: number) {
    if (!options[index]) return
    input.current?.focus()
    edit(options[index].value)
  }
  function close() {
    setMode('closed')
    setActive(-1)
  }

  return <search onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close() }}>
    <form method="get" action={paths[kind]} onSubmit={e => { e.preventDefault(); close(); input.current?.blur() }}>
      <label htmlFor="query" className="sr-only">Paieška kataloge</label>
      <div className="searchbox">
        <Search size={23} aria-hidden="true"/>
        <input ref={input} id="query" name="q" type="search" role="combobox" value={q}
          aria-expanded={open} aria-autocomplete="list" aria-controls="choices"
          aria-activedescendant={open && options[active] ? 'choice' + active : undefined}
          placeholder={placeholders[kind]} autoCapitalize="none" autoCorrect="off"
          spellCheck={false} enterKeyHint="search" onChange={e => edit(e.target.value)}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
            if (e.key === 'Escape' && open) { e.preventDefault(); close() }
            if (e.key === 'Enter' && open && active >= 0) { e.preventDefault(); select(active) }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              if (!open) setMode('suggest')
              const next = e.key === 'ArrowDown' ? active + 1 : active < 0 ? options.length - 1 : active - 1
              setActive((next + options.length) % (options.length || 1))
            }
          }}/>
        {q && <button className="clear" type="button" aria-label="Išvalyti paiešką"
          onClick={() => { edit(''); input.current?.focus() }}><X size={18}/></button>}
        <button type="button" className="filters" aria-label="Filtrai" aria-expanded={mode === 'filters'}
          aria-controls="choices" onClick={() => {
            input.current?.focus()
            setActive(-1)
            setMode(mode === 'filters' ? 'closed' : 'filters')
          }}><SlidersHorizontal size={17} aria-hidden="true"/><span>Filtrai</span></button>
      </div>
      <ul id="choices" role="listbox" aria-label="Paieškos pasiūlymai" hidden={!open}>
        {options.map((item, i) => <li key={i} id={'choice' + i} role="option"
          aria-selected={i === active} onMouseDown={e => e.preventDefault()} onClick={() => select(i)}>
          <strong>{item.label}</strong><span>{item.hint}</span>
        </li>)}
      </ul>
    </form>
    {selected.length > 0 && <div className="chips">
      {selected.map((token, i) => <button key={i} aria-label={'Pašalinti filtrą ' + token.raw}
        onClick={() => {
          edit(tokens.filter(t => t !== token).map(t => t.raw).join(' '))
          close()
          input.current?.focus()
        }}>{token.raw}<X size={14} aria-hidden="true"/></button>)}
    </div>}
  </search>
}
