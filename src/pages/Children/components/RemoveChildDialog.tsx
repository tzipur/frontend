import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import ConfirmDialog from '../../../components/ConfirmDialog';
import type { StoriesChoice } from '../../../api/account';
import type { FamilyChild } from '../../../api/registration';
import { errorKey } from '../../Register/lib/errors';
import { removalText } from '../lib/childText';

interface Props {
  child: FamilyChild;
  /** The child's stories; null when they couldn't be counted (KIDS 2.3 step 1). */
  stories: number | null;
  busy: boolean;
  /** E-71: the last try failed, and nothing was changed. */
  failed: boolean;
  onConfirm: (stories: StoriesChoice) => void;
  onCancel: () => void;
}

/** Remove a child (15, KIDS 3.3). With no stories the choice is hidden and move is sent. */
export default function RemoveChildDialog({ child, stories, busy, failed, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  const questionId = useId();
  const [choice, setChoice] = useState<StoriesChoice>('move');
  const { body, question } = removalText(t, child, stories);
  const name = child.child_nickname;

  return (
    <ConfirmDialog
      title={t('children.remove.title', { name })}
      body={question ? `${body} ${question}` : body}
      icon={<Trash2 className="h-6 w-6" />}
      confirmLabel={t('children.remove.confirm', { name })}
      destructive
      busy={busy}
      onConfirm={() => onConfirm(question ? choice : 'move')}
      onCancel={onCancel}
    >
      {question && (
        <div role="radiogroup" aria-labelledby={questionId} className="flex flex-col">
          <span id={questionId} className="sr-only">{question}</span>
          {(['move', 'delete'] as const).map((option) => (
            <label key={option} className="flex min-h-12 cursor-pointer items-center gap-3 px-2 text-sm text-tzipur-brown">
              <input
                type="radio"
                name={questionId}
                value={option}
                checked={choice === option}
                disabled={busy}
                className="h-5 w-5 accent-tzipur-sky"
                onChange={() => setChoice(option)}
              />
              {t(`children.remove.${option}`)}
            </label>
          ))}
        </div>
      )}
      {failed && (
        <p role="alert" className="text-center text-sm font-bold text-tzipur-error">
          {t(errorKey('KIDS_E71'))}
        </p>
      )}
    </ConfirmDialog>
  );
}
