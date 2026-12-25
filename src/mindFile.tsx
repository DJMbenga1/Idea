// What a man is like, as well as anyone can tell from the outside. What he has
// not told anybody is not here, though the page may say that there is something.
import { date, last, type Soldier } from './model'
import { find, called, list } from './annals'
import { emotions, mindOf, says, type Feeling } from './feelings'
import { convictionsOf, marks, quirks, relation, secrets, turnings } from './nature'
import { forms } from './works'
import type { UI } from './ui'

const strength = (n: number) => (Math.abs(n) >= 38 ? 'Surely' : Math.abs(n) >= 28 ? 'Firmly' : 'Mostly')
const means = (n: number) =>
  n < 15
    ? 'He is broke.'
    : n < 60
      ? 'He has a little money.'
      : n < 160
        ? 'He has some money put by.'
        : 'He is flush.'

export function MindFile({ s, ui, active }: { s: Soldier; ui: UI; active: boolean }) {
  const { c } = ui
  const m = mindOf(c, s)
  const y = c.yard
  const nature = marks(m, 6)
  const creeds = convictionsOf(m)
  const known = y?.secrets[s.id]
  const secret = m.past.secret && secrets[m.past.secret]
  const row = (f: Feeling, note = '') => {
    // A feeling that he hides is never linked to what caused it.
    const e = f.hush ? undefined : find(c, f.event)
    const text = says(f) + note
    return (
      <li key={f.day + f.emotion + f.over}>
        <time>{date(f.day).slice(0, 6)}</time>
        {e && !e.hidden ? <button onClick={() => ui.annals(e.id)}>{text}</button> : <span>{text}</span>}
      </li>
    )
  }
  const turning = turnings[m.past.turning]
  const [habit] = quirks[m.past.quirk]
  const recent = [...m.recent].filter((f) => f.emotion !== 'Indifference').reverse()
  const shown = recent.slice(0, 7)
  const lasting = m.lasting
    .filter((f) => !shown.some((r) => r.event != null && r.event === f.event))
    .sort((a, b) => b.force - a.force)
  const well = m.past.kin.filter((k) => !k.gone && !k.trouble && !k.note)
  return (
    <div className="fileColumns mindPage">
      <section>
        <h3>{m.nickname ? 'They call him “' + m.nickname.name + '”' : 'His nature'}</h3>
        {m.nickname && (
          <p className="mindAside">
            {called(c, m.nickname.by)} started it, on {date(m.nickname.day)}.
          </p>
        )}
        <p>
          {nature.length
            ? nature.map((r) => r.text).join(' ')
            : 'There is nothing about him that people remark on, and he has remarked on that.'}
        </p>
        <p>
          {habit} He cannot bear {m.past.fear}.{active && ' ' + means(m.purse)}
          {m.making &&
            active &&
            ' ' +
              (m.making.taken
                ? m.making.brought == null
                  ? 'He is making something behind a blanket, and says he needs ' + m.making.wants + '.'
                  : 'He is making something behind a blanket.'
                : 'He has begun ' + lowerNoun(forms[m.making.form].noun) + '.')}
        </p>
        <h3>What he holds</h3>
        {creeds.length ? (
          <ul className="mindCreeds">
            {creeds.map((k) => (
              <li key={k.key}>
                <small>{strength(k.n)}</small>
                <span>{k.text.charAt(0).toUpperCase() + k.text.slice(1)}.</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>He can see both sides of most things, and has annoyed both.</p>
        )}
        <h3>Where he comes from</h3>
        <p>
          <strong>{turning.title}.</strong> {turning.text}
        </p>
        <p>
          {well.length > 0 && 'At home, ' + list(well.map(relation)) + '. '}
          {m.past.kin
            .filter((k) => !well.includes(k))
            .map((k) => {
              const t = relation(k)
              return (
                t.charAt(0).toUpperCase() +
                t.slice(1) +
                (k.gone ? ' is dead.' : k.trouble ? ' is in difficulty.' : k.note ? ' ' + k.note : '.')
              )
            })
            .join(' ')}
        </p>
        {secret &&
          (known?.open != null ? (
            <p>
              <strong>Since {date(known.open)} everyone knows.</strong> {secret.text}
            </p>
          ) : (
            <p className="mindAside">There is something he does not talk about.</p>
          ))}
      </section>
      <section>
        <h3>On his mind</h3>
        {recent.length ? (
          <ul className="mindFeelings">{shown.map((f) => row(f))}</ul>
        ) : (
          <p>Nothing he would admit to.</p>
        )}
        {lasting.length > 0 && (
          <>
            <h3>What stays with him</h3>
            <ul className="mindFeelings">
              {lasting
                .slice(0, 6)
                .map((f) =>
                  row(
                    f,
                    (f.first && f.first !== f.emotion
                      ? ' At first he ' + emotions[f.first][1] + '.'
                      : '') + (f.back ? ' It has come back to him ' + often(f.back.times) + '.' : ''),
                  ),
                )}
            </ul>
          </>
        )}
        {m.core.length > 0 && (
          <>
            <h3>What changed him</h3>
            <ul className="mindFeelings">
              {m.core.map((k) => {
                const e = k.hush ? undefined : find(c, k.event)
                const text = (k.hush ? 'Something he has not explained.' : says(k)) + ' ' + k.change
                return (
                  <li key={k.since}>
                    <time>{date(k.since).slice(0, 6)}</time>
                    {e && !e.hidden ? (
                      <button onClick={() => ui.annals(e.id)}>{text}</button>
                    ) : (
                      <span>{text}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
        {y && (
          <button className="fileLink messArchive" onClick={() => ui.annals(undefined, s.id)}>
            {last(s)} in the annals ↗
          </button>
        )}
      </section>
    </div>
  )
}
const often = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times')
const lowerNoun = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
