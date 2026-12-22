import { trainingBoost } from './management'
import { useState } from 'react'
import { Avatar, type UI } from './ui'
import { cash, date, last, timecode, clamp, type Soldier } from './model'
import { memberById } from './career'
import { rating } from './attributes'
import { stages, drills, drillNames, concernText, type Drill } from './drills'
import {
  eligibility,
  forecastLesson,
  grade,
  prepare,
  recommendDrill,
  recordOf,
  schedule,
  teaching,
  teachingStyle,
  timetable,
  workloads,
  type Pace,
} from './school'
import './fieldSchool.css'

export function SchoolSummary({ s, ui }: { s: Soldier; ui: UI }) {
  const pupil = teaching(ui.c, s),
    course = s.course
  return (
    <div className="schoolSummary">
      <b>{course ? 'Studying · ' + course.drill : pupil ? 'Teaching ' + pupil.name : 'Field school'}</b>
      <small>
        {s.prepared?.length
          ? 'Prepared · ' + s.prepared.map((p) => p.drill).join(' / ')
          : 'No field drills prepared.'}
      </small>
      {s.setback && (
        <small className="schoolGold">
          {concernText(s.setback)} · {s.setback.left} left
        </small>
      )}
      {ui.c.team.includes(s) && ui.c.funds >= 0 && (
        <button className="fileLink" onClick={() => ui.train(s.id)}>
          Open field school ↗
        </button>
      )}
    </div>
  )
}

export function SchoolNav({
  ui,
  attributes,
  toggle,
}: {
  ui: UI
  attributes: boolean
  toggle: (on: boolean) => void
}) {
  const sessions = timetable(ui.c)
  return (
    <div className="schoolNav panel">
      <button aria-pressed={!attributes} onClick={() => toggle(false)}>
        Field school
      </button>
      <button aria-pressed={attributes} onClick={() => toggle(true)}>
        Attribute training
      </button>
      <span className="spacer" />
      <span>
        {sessions.length} field {sessions.length === 1 ? 'class' : 'classes'} ·{' '}
        {cash(sessions.reduce((n, p) => n + p.cost, 0))} on rest day
      </span>
      <button onClick={ui.rest}>[N] Advance day</button>
    </div>
  )
}

export function FieldSchool({ ui }: { ui: UI }) {
  const c = ui.c
  const s = c.team.find((t) => t.id === ui.student?.id) ?? c.team[0]
  if (!s) return <p>Recruit an operator to start a course.</p>
  return (
    <div className="schoolLayout">
      <div className="schoolDesk panel">
        <aside className="schoolRoster">
          <h3>
            Personnel <span>{c.team.length}</span>
          </h3>
          {c.team.map((t) => {
            const pupil = teaching(c, t)
            const session = t.course && forecastLesson(c, t, t.course)
            return (
              <button key={t.id} aria-pressed={s.id === t.id} onClick={() => ui.train(t.id)}>
                <Avatar s={t} />
                <div>
                  <strong>{t.name}</strong>
                  <small>
                    {t.days
                      ? 'Medical · ' + t.days + 'd'
                      : pupil
                        ? 'Teaching ' + last(pupil)
                        : session
                          ? session.reason || session.availability || session.course.drill
                          : t.training
                            ? 'Attribute training'
                            : t.setback
                              ? 'Setback · Review'
                              : t.prepared?.length
                                ? t.prepared.length + ' prepared'
                                : 'Available'}
                  </small>
                </div>
              </button>
            )
          })}
        </aside>
        <Student key={s.id + '/' + ui.student?.drill} s={s} ui={ui} />
      </div>
      <LearningLog key={s.id} ui={ui} s={s} />
    </div>
  )
}
function Student({ s, ui }: { s: Soldier; ui: UI }) {
  const c = ui.c,
    f = c.files[s.id]
  const rec = recommendDrill(s, f)
  const [drill, select] = useState<Drill>(ui.student?.id === s.id ? (ui.student.drill ?? rec) : rec)
  const n = drillNames.filter((d) => grade(recordOf(f, d))).length
  return (
    <>
      <section className="schoolRecord">
        <div className="schoolIdentity">
          <Avatar s={s} />
          <div>
            <h2>{s.name}</h2>
            <small>
              {f.track} · Age {s.age} · {s.ops} ops · {Math.round(s.fitness)}% fit
            </small>
          </div>
          <button onClick={() => ui.profile(s.id, 'Development')}>File ↗</button>
        </div>
        {s.setback && (
          <button className="schoolWarning" onClick={() => select(s.setback!.drill)}>
            {concernText(s.setback)} · {s.setback.left} left. Review {s.setback.drill} ↗
          </button>
        )}
        <h3>
          Field drills <span>{n} / 6 learned</span>
        </h3>
        <div className="schoolRows">
          {drillNames.map((d) => {
            const p = recordOf(f, d),
              level = grade(p)
            const ready = s.prepared?.some((x) => x.drill === d)
            return (
              <button key={d} aria-pressed={drill === d} onClick={() => select(d)}>
                <div>
                  <b>{d}</b>
                  <small>
                    {drills[d].skill} {rating(s, drills[d].skill)} ·{' '}
                    {ready
                      ? 'Prepared'
                      : s.course?.drill === d
                        ? 'In class'
                        : level
                          ? 'On file'
                          : d === rec
                            ? 'Suggested'
                            : 'Practice'}
                  </small>
                </div>
                <div className="schoolMeter">
                  <i style={{ width: (p?.points ?? 0) + '%' }} />
                </div>
                <div>
                  {level ? stages[level] : (p?.points ?? 0) + '/100'}
                  {level > 0 && <small>{p?.uses} ops</small>}
                </div>
              </button>
            )
          })}
        </div>
        <div className="readyDrills">
          <small>Prepared at deployment</small>
          {[0, 1].map((i) => {
            const slot = s.prepared?.[i]
            return (
              <button key={i} disabled={!slot} onClick={() => slot && select(slot.drill)}>
                {i + 1} · {slot?.drill ?? 'Empty'}
              </button>
            )
          })}
        </div>
      </section>
      <section className="schoolLesson">
        <h3>
          {drill}
          <span>{stages[grade(recordOf(f, drill))]}</span>
        </h3>
        <p>{drills[drill].effect}</p>
        {grade(recordOf(f, drill)) ? (
          <Mastery ui={ui} s={s} drill={drill} />
        ) : (
          <CoursePlan key={drill} ui={ui} s={s} drill={drill} />
        )}
      </section>
    </>
  )
}
type Props = { ui: UI; s: Soldier; drill: Drill }
function lessonReport(ui: UI, day: number) {
  return (
    ui.c.reports.find((r) => r.day === day) ?? (ui.c.lifeline?.day === day ? ui.c.lifeline : undefined)
  )
}
function Mastery({ ui, s, drill }: Props) {
  const f = ui.c.files[s.id],
    p = recordOf(f, drill)!
  const ready = s.prepared?.some((item) => item.drill === drill)
  const change = (replace?: Drill) => ui.change((c) => prepare(c, s.id, drill, replace))
  const coach = p.teacher != null && memberById(ui.c, p.teacher)
  const lastUse = f.tours.findLast((t) =>
    t.lessons?.some((e) => e.kind === 'Applied' && e.drill === drill),
  )
  const action = lastUse?.lessons?.find((e) => e.kind === 'Applied' && e.drill === drill)
  const report = lastUse && lessonReport(ui, lastUse.day)
  return (
    <>
      <div className="schoolOrigin">
        <b>{p.origin}</b>
        <small>
          {p.sessions} {p.sessions === 1 ? 'class' : 'classes'} · {p.uses} independent{' '}
          {p.uses === 1 ? 'use' : 'uses'}
        </small>
        {coach && (
          <button onClick={() => ui.profile(coach.id, 'Development')}>Mentor · {coach.name} ↗</button>
        )}
        {coach && ui.c.team.includes(coach) && (
          <small>
            When deployed together, {last(coach)} can still prompt {last(s)} if pressure disrupts this
            drill.
          </small>
        )}
      </div>
      <div className="schoolSteps">
        {[0, 2, 4].map((n, i) => (
          <span key={n} className={p.uses >= n ? 'achieved' : ''}>
            {stages[i + 1]}
            <small>{n ? n + ' ops' : '100 pts'}</small>
          </span>
        ))}
      </div>
      <p>
        {grade(p) === 3
          ? 'Can teach this drill regardless of attribute grade.'
          : 'Using a prepared drill on separate deployments builds reliability under pressure. Four uses qualify him to teach it.'}
      </p>
      {lastUse && (
        <div className="schoolLast">
          <small>
            Last applied · {lastUse.name} · {date(lastUse.day)}
          </small>
          {action && report && (
            <button onClick={() => ui.watchLesson(report, s.id, action)}>
              Watch {timecode(action.time)} ↗
            </button>
          )}
        </div>
      )}
      {s.setback?.drill === drill && (
        <p className="schoolGold">Using this drill in the field can resolve his setback.</p>
      )}
      {ready ? (
        <button className="secondary" onClick={() => change()}>
          Remove from prepared drills
        </button>
      ) : (s.prepared?.length ?? 0) < 2 ? (
        <button className="primary" onClick={() => change()}>
          Prepare for deployment
        </button>
      ) : (
        <>
          <small>Both slots are full. The replaced drill stays on file.</small>
          {s.prepared!.map((p) => (
            <button className="secondary" key={p.drill} onClick={() => change(p.drill)}>
              Replace {p.drill}
            </button>
          ))}
        </>
      )}
    </>
  )
}
function CoursePlan({ ui, s, drill }: Props) {
  const c = ui.c
  const instructors = c.team.filter((t) => t.id !== s.id)
  const active = s.course?.drill === drill
  const [pace, setPace] = useState<Pace>(active ? s.course!.pace : 'Standard')
  const [mentor, setMentor] = useState<number | undefined>(active ? s.course?.mentor : undefined)
  const plan = { drill, pace, mentor }
  const { v, style, bonus, base, points, days, reason, availability, recovery, cost, reflection } =
    forecastLesson(c, s, plan)
  const staffBonus = trainingBoost(c)
  const mentorBonus = bonus - staffBonus
  const same = active && pace === s.course?.pace && mentor === s.course.mentor
  const pupil = teaching(c, s)
  const options = instructors.map((t) => ({ t, reason: eligibility(c, s, t, drill) }))
  const book = recordOf(c.files[s.id], drill)
  const closing = Math.round(clamp(s.fitness + recovery))
  const request = c.files[s.id].request
  const absent = mentor != null && !instructors.some((t) => t.id === mentor)
  return (
    <>
      {book?.last && (
        <small>
          <b>Last progress</b> · {book.last}
        </small>
      )}
      <small>
        <b>Field experience</b> · {drills[drill].evidence}
      </small>
      {pupil ? (
        <>
          <div className="schoolOrigin">
            Teaching {pupil.name} · {pupil.course!.drill}. Finish or cancel his class before studying.
          </div>
          <button className="secondary" onClick={() => ui.train(pupil.id)}>
            View student ↗
          </button>
        </>
      ) : (
        <>
          <div className="schoolField">
            <label htmlFor="mentor">Mentor</label>
            <select
              id="mentor"
              value={mentor ?? ''}
              onChange={(e) => setMentor(e.target.value === '' ? undefined : Number(e.target.value))}
            >
              <option value="">Independent study</option>
              {absent && (
                <option value={mentor} disabled>
                  Mentor away
                </option>
              )}
              {options.map(({ t, reason: r }) => (
                <option key={t.id} value={t.id} disabled={!!r}>
                  {t.name} · {rating(t, drills[drill].skill)}
                  {r ? ' · ' + r : ' · ' + teachingStyle(t)}
                </option>
              ))}
            </select>
          </div>
          {v ? (
            <div className="schoolTeacher">
              <Avatar s={v} />
              <div>
                <b>
                  {style} · +{mentorBonus} coaching
                </b>
                <small>
                  {style === 'Patient'
                    ? 'Helps sensitive or shaken students.'
                    : style === 'Demanding'
                      ? 'Expects high fitness and morale.'
                      : 'Practises the same steps consistently.'}{' '}
                  {c.files[v.id].school?.taught ?? 0}{' '}
                  {c.files[v.id].school?.taught === 1 ? 'lesson' : 'lessons'} taught.
                </small>
              </div>
            </div>
          ) : (
            <small>
              Choose an instructor or someone at grade 14+ with a two-grade lead. One pupil per mentor.
            </small>
          )}
          <div className="schoolPace">
            {(Object.keys(workloads) as Pace[]).map((key) => (
              <button key={key} aria-pressed={pace === key} onClick={() => setPace(key)}>
                {key}
                <small>{cash(workloads[key].cost)}</small>
              </button>
            ))}
          </div>
          <div className="schoolForecast">
            <div>
              <span>Next class</span>
              <b>
                {reason || availability
                  ? 'Paused'
                  : (book?.points ?? 0) + ' → ' + ((book?.points ?? 0) + points) + '/100'}
              </b>
            </div>
            <div>
              <span>Fitness</span>
              <b>
                {Math.round(s.fitness)}%{!availability && !reason ? ' → ' + closing + '%' : ''}
              </b>
            </div>
            <small>
              {reason ||
                availability ||
                base +
                  ' base' +
                  (mentorBonus ? ' + ' + mentorBonus + ' mentor' : '') +
                  (staffBonus ? ' + ' + staffBonus + ' HQ' : '') +
                  (reflection ? ' + 12 setback review' : '') +
                  ' · About ' +
                  days +
                  (days === 1 ? ' class' : ' classes')}
            </small>
          </div>
          {(availability || reason) && <small>Resumes when eligible. No charge while paused.</small>}
          {request?.promised && request.kind === 'Study' && (
            <small className="schoolGold">
              {request.skill === drills[drill].skill
                ? 'One completed class fulfils the promise.'
                : 'Promised training in ' +
                  request.skill +
                  '. Choose a matching drill or attribute training.'}
            </small>
          )}
          {request?.promised && request.kind === 'Rest' && (
            <small className="schoolGold">A class does not count towards the promised day off.</small>
          )}
          {s.training && (
            <small className="schoolGold">
              Enrolling stops paid attribute training. Progress stays on file.
            </small>
          )}
          {reflection > 0 && <small className="schoolGold">The first class resolves the setback.</small>}
          {same ? (
            <button className="secondary" onClick={() => ui.change((d) => schedule(d, s.id))}>
              Stop course · Keep progress
            </button>
          ) : (
            <button
              className="primary"
              disabled={!!reason}
              onClick={() => ui.change((d) => schedule(d, s.id, plan))}
            >
              {active ? 'Update course' : s.course ? 'Replace ' + s.course.drill : 'Start course'} ·{' '}
              {cash(cost)}/class
            </button>
          )}
          <small>
            {same ? 'Enrolled. Advance the day to train. ' : ''}
            {v
              ? 'Both stay at base to practise. Together in combat he may offer a reminder.'
              : 'Classes run at base. Deployment pauses the course.'}
          </small>
        </>
      )}
    </>
  )
}
function LearningLog({ ui, s }: { ui: UI; s: Soldier }) {
  const f = ui.c.files[s.id],
    school = f.school
  const [all, show] = useState(false)
  const rows = [
    ...f.events
      .filter(
        (e) =>
          e.kind === 'Training' ||
          e.title === 'Regained confidence' ||
          e.detail.includes('in Field school.'),
      )
      .map((e) => ({ day: e.day, title: e.title, detail: e.detail, lesson: undefined })),
    ...f.tours.flatMap((t) =>
      (t.lessons ?? []).map((e) => ({
        day: t.day,
        title: e.kind + ' · ' + e.drill,
        detail: t.name + ' / ' + timecode(e.time) + ' · ' + e.detail,
        lesson: e,
      })),
    ),
    ...f.tours.flatMap((t) =>
      (t.practice ?? []).map((p) => ({
        day: t.day,
        title: p.drill + ' · +' + p.points + ' practice',
        detail:
          t.name +
          (p.mentor == null
            ? ' · Field experience'
            : ' · Prompt from ' + last(memberById(ui.c, p.mentor)!)),
        lesson: undefined,
      })),
    ),
  ].sort((a, b) => b.day - a.day)
  return (
    <div className="schoolBelow">
      <section className="panel">
        <h3>
          Learning record <span>{rows.length} entries</span>
        </h3>
        {!rows.length && (
          <p>
            Classes, setbacks and decisions under pressure will appear here. Field experience builds
            progress even without a course.
          </p>
        )}
        {rows.slice(0, all ? undefined : 5).map((e, i) => {
          const lesson = e.lesson
          const r = lesson && lessonReport(ui, e.day)
          return (
            <div className="schoolLog" key={i}>
              <time>{date(e.day)}</time>
              <div>
                <b>{e.title}</b>
                <small>{e.detail}</small>
              </div>
              {r && lesson && (
                <button
                  title={'Watch ' + e.title + ' at ' + timecode(lesson.time)}
                  onClick={() => ui.watchLesson(r, s.id, lesson)}
                >
                  Watch ↗
                </button>
              )}
            </div>
          )
        })}
        {rows.length > 5 && (
          <button className="schoolMore" onClick={() => show(!all)}>
            {all ? 'Recent only' : 'Read all ' + rows.length + ' entries'}
          </button>
        )}
      </section>
      <section className="panel">
        <h3>
          Teaching record
          <span>
            {school?.taught ?? 0} {school?.taught === 1 ? 'lesson' : 'lessons'}
          </span>
        </h3>
        <p>
          <b>{teachingStyle(s)} tutor</b> · Leadership {s.stats.Leadership}/20
        </p>
        <small>
          Trust, teaching experience and the pupil’s temperament affect progress. Teaching reduces the
          instructor’s fitness recovery.
        </small>
        {Object.entries(school?.students ?? {}).map(([id, count]) => {
          const v = memberById(ui.c, +id)!
          const studies = drillNames.filter((d) => recordOf(ui.c.files[v.id], d)?.teacher === s.id)
          return (
            <button
              className="schoolStudent"
              key={id}
              onClick={() => (ui.c.team.includes(v) ? ui.train(v.id, studies[0]) : ui.profile(v.id))}
            >
              <Avatar s={v} />
              <div>
                {v.name} · {count} {count === 1 ? 'lesson' : 'lessons'} ↗
                {studies.map((d) => {
                  const p = recordOf(ui.c.files[v.id], d)!
                  return (
                    <small key={d}>
                      {d} · {grade(p) ? stages[grade(p)] + ' · ' + p.uses + ' ops' : p.points + '/100'}
                    </small>
                  )
                })}
              </div>
            </button>
          )
        })}
      </section>
    </div>
  )
}
