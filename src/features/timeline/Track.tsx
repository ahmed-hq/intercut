import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core'
import { SortableContext, horizontalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import './Track.css'
import { Clip } from './Clip.tsx'
import { useProject } from '../../app/store.ts'
import { totalDuration } from '../../lib/duration.ts'
import { layoutClips, rulerMarks, timeToX, trackWidth, trimPositions } from '../../lib/track.ts'

/** Keeps drag movement on the horizontal axis only. */
const restrictToHorizontal: Modifier = ({ transform }) => ({ ...transform, y: 0 })

/**
 * Figma: Track (10037:1222).
 *
 * A second-ruler across the top, duration-sized clips beneath it, a trim
 * handle in each gap, and the playhead with its knob over everything.
 * Dragging the handles arrives in a later issue.
 */
export function Track() {
  const slides = useProject((state) => state.slides)
  const defaultDuration = useProject((state) => state.defaultDuration)
  const selectedId = useProject((state) => state.selectedId)
  const select = useProject((state) => state.select)
  const seek = useProject((state) => state.seek)
  const remove = useProject((state) => state.remove)
  const setOverride = useProject((state) => state.setOverride)
  const reorder = useProject((state) => state.reorder)
  const time = useProject((state) => state.time)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // Space only (not dnd-kit's default Space+Enter) for pickup/drop, so
    // Enter stays free for a clip's own keyboard selection.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const from = slides.findIndex((s) => s.id === active.id)
    const to = slides.findIndex((s) => s.id === over.id)
    if (from !== -1 && to !== -1) reorder(from, to)
  }

  if (slides.length === 0) return <div className="track" />

  const boxes = layoutClips(slides, defaultDuration)
  const total = totalDuration(slides, defaultDuration)
  const marks = rulerMarks(boxes, total)
  const trims = trimPositions(boxes)
  const playheadX = timeToX(boxes, Math.min(time, total))

  return (
    <div className="track">
      <div className="track__inner" style={{ width: `${trackWidth(boxes)}px` }}>
        {marks.map((mark) =>
          mark.label ? (
            <span
              key={mark.time}
              className="track__label tabular"
              data-first={mark.time === 0 ? '' : undefined}
              style={{ left: `${mark.x}px` }}
            >
              {mark.label}
            </span>
          ) : (
            <span key={mark.time} className="track__tick" style={{ left: `${mark.x}px` }} />
          ),
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          modifiers={[restrictToHorizontal]}
        >
          <SortableContext items={slides.map((s) => s.id)} strategy={horizontalListSortingStrategy}>
            {slides.map((slide, index) => (
              <Clip
                key={slide.id}
                slide={slide}
                index={index}
                box={boxes[index]!}
                selected={slide.id === selectedId}
                onSelect={() => {
                  select(slide.id === selectedId ? null : slide.id)
                  seek(boxes[index]!.start)
                }}
                onRemove={() => remove(slide.id)}
                onSetOverride={(seconds) => setOverride(slide.id, seconds)}
              />
            ))}
          </SortableContext>
        </DndContext>

        {trims.map((x, index) => (
          <span key={index} className="track__trim" style={{ left: `${x}px` }} aria-hidden="true" />
        ))}

        <span className="track__playhead" style={{ left: `${playheadX}px` }} aria-hidden="true">
          <span className="track__knob" />
        </span>
      </div>
    </div>
  )
}
