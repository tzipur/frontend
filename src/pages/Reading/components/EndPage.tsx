import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, ChevronDown, Lightbulb } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../../components/Button';
import { ButtonGroup } from '../../../components/ButtonGroup';
import { emitEvent } from '../../../api/events';
import type { ReadableStory } from '../../../api/stories';
import { useAuth } from '../../../contexts/AuthContext';
import { useSaveFlow } from '../../../hooks/useSaveFlow';
import { shelfChildOf } from '../../../lib/shelves';

interface EndPageProps {
  goPrev: () => void;
  goFirst: () => void;
  coachingTip?: string;
  storyId?: string;
  /** The story read: what saving it needs (its shelf, and whether it's saved already). */
  story?: ReadableStory;
}

/**
 * The reader's end page (35 registered, 36 guest; GEN 3.10, 3.11). Saving is
 * voluntary: שמירת הסיפור puts the story on a shelf (LIB 2.3, the save flow),
 * and isn't shown for a story that is saved already.
 */
export default function EndPage({ goPrev, goFirst, coachingTip, storyId, story }: EndPageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const [isTipExpanded, setIsTipExpanded] = useState(false);
  const [tipEmitted, setTipEmitted] = useState(false);
  const [saved, setSaved] = useState(false);
  // E-52: the story is gone, so the page has nothing left to offer. Replace,
  // so an open picker's entry goes too.
  const saveFlow = useSaveFlow({ onGone: () => navigate('/', { replace: true }), onSaved: () => setSaved(true) });

  const wasSaved = !!story && 'status' in story && story.status === 'approved';
  const createdFor = story?.created_for ?? null;
  // The line under the button says where the story goes, when that is known
  // without asking: its child's shelf, or the general one in a family with no
  // children. A guest's invite (36) has no line.
  const familyLoaded = saveFlow.childrenLoaded;
  const child = shelfChildOf(createdFor, saveFlow.children);
  const shelfLine = !isLoggedIn || !familyLoaded
    ? null
    : child
      ? t('reading.end.toChild', { name: child.child_nickname ?? '' })
      : saveFlow.children.length === 0
        ? t('reading.end.toGeneral')
        : null;

  const handleSave = () => {
    if (story) void saveFlow.start({ story_id: story.story_id, title: story.title, created_for: createdFor });
  };

  const toggleTip = () => {
    // F-D metrics: count the first time the parent opens the coaching tip.
    if (!isTipExpanded && !tipEmitted) {
      setTipEmitted(true);
      emitEvent('parent_tip_opened', storyId);
    }
    setIsTipExpanded((v) => !v);
  };

  return (
    <div className="flex-1 w-full flex flex-col px-2 sm:px-4 pt-2 sm:pt-4 pb-4 sm:pb-6 overflow-hidden">
      {/* Top Section - Title and Back Button */}
      <div className="flex flex-row items-center justify-center gap-3 shrink-0 mb-6">
        <button
          onClick={goPrev}
          aria-label={t('reading.prevPage')}
          className="p-1 sm:p-1.5 text-tzipur-brown/70 hover:bg-tzipur-sand hover:text-tzipur-brown rounded-full transition-colors"
        >
          <ChevronRight className="w-[clamp(1.5rem,4dvh,2rem)] h-[clamp(1.5rem,4dvh,2rem)] ltr:-scale-x-100" strokeWidth={2.5} />
        </button>
        <h2 className="font-sans font-bold text-tzipur-sky leading-none mb-1 text-[clamp(2rem,5dvh,3rem)]">
          {t('reading.end.title')}
        </h2>
      </div>

      {/* Middle Section - Coaching Tip */}
      {coachingTip && (
        <div className="w-full bg-tzipur-sand/40 rounded-2xl p-3 sm:p-4 border border-tzipur-border/50 shadow-sm relative overflow-hidden mb-[clamp(1rem,3dvh,2.5rem)] shrink-0">
          <button
            onClick={toggleTip}
            className="flex items-center justify-between w-full text-start focus:outline-none"
          >
            <div className="flex items-center gap-2">
              <div className="bg-tzipur-surface p-1 sm:p-1.5 rounded-full text-tzipur-sky shadow-sm border border-tzipur-sky/10">
                <Lightbulb strokeWidth={2.5} className="w-[clamp(1.25rem,3dvh,1.75rem)] h-[clamp(1.25rem,3dvh,1.75rem)]" />
              </div>
              <h3 className="font-bold text-tzipur-sky text-[clamp(1rem,3dvh,1.5rem)]">
                {t('reading.end.coachingTitle')}
              </h3>
            </div>
            <ChevronDown 
              className={`w-6 h-6 text-tzipur-sky transition-transform duration-300 ${isTipExpanded ? 'rotate-180' : ''}`} 
            />
          </button>
          
          <div 
            className={`grid transition-all duration-300 ease-in-out ${
              isTipExpanded ? 'grid-rows-[1fr] mt-3 opacity-100' : 'grid-rows-[0fr] mt-0 opacity-0'
            }`}
          >
            <div className="overflow-hidden">
              <p className="text-tzipur-brown/90 font-medium leading-[1.6] text-[clamp(0.875rem,2.5dvh,1.25rem)]">
                {coachingTip}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Section - Save Story / Read Again.
          ButtonGroup makes each child flex-1, and in RTL the first child sits on
          the right -- so "save story" is read first and carries the filled
          (primary) style: after a read, saving is the main offer. "Read again"
          is the secondary action on the left. */}
      <ButtonGroup>
        {saved ? (
          <p role="status" className="flex items-center justify-center gap-2 font-bold text-tzipur-ok">
            <Check aria-hidden="true" className="h-5 w-5" />
            {t('reading.end.saved')}
          </p>
        ) : (
          !wasSaved && (
            <Button
              variant="primary"
              onClick={handleSave}
              disabled={!story || saveFlow.isSaving}
              aria-busy={saveFlow.isSaving}
              className="flex-col !gap-0"
            >
              {t('reading.end.save')}
              {shelfLine && <small className="text-xs font-normal opacity-90">{shelfLine}</small>}
            </Button>
          )
        )}
        <Button
          variant="secondary"
          onClick={goFirst}
        >
          {t('reading.end.readAgain')}
        </Button>
      </ButtonGroup>
      <Button
        variant="ghost"
        className="mt-2 shrink-0"
        onClick={() => navigate('/create', { state: createdFor ? { childId: createdFor } : undefined })}
      >
        {t('reading.end.create')}
      </Button>
      {saveFlow.picker}
    </div>
  );
}
