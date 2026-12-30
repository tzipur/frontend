import { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../hooks/useAuth';
import { useFamilyChildren, useGenerateStory, useStoryOptions } from '../../../api';
import { deviceStore } from '../../../lib/deviceStore';
import { useTurnstile } from '../../../lib/turnstile';
import { useCooldown } from '../../Register/hooks/useCooldown';
import { ensureSession } from '../../Register/lib/authFlow';
import type { AnyErrorId } from '../../Register/lib/errors';
import { notifyError } from '../../Register/lib/notify';
import type { ValidationAlert } from '../components/SafetyAlertModal';
import { useHistoryOverlay } from '../../../hooks/useHistoryOverlay';
import { ageOf, childGroup, generalGroup } from '../lib/storyLength';

/** Toasts that come with a נסו שוב button. */
const RETRYABLE = new Set<AnyErrorId>(['E01', 'E02']);

export function useCreation() {
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation();
    const { isLoggedIn, userId } = useAuth();

    // KIDS 4.1: the family's children for the child picker. A failure leaves the picker out.
    const { data: family } = useFamilyChildren(isLoggedIn && !!userId);
    const familyChildren = family?.children ?? [];
    const children = familyChildren.map((child) => ({ id: child.child_user_id, nickname: child.child_nickname }));
    // GEN 4.1: the length choices, for a registered parent. A guest gets the
    // guest length on the server. A failure leaves the length out.
    const { data: options } = useStoryOptions(isLoggedIn);

    const [selectedTrack, setSelectedTrack] = useState<string | null>(null);
    const [freeText, setFreeText] = useState('');
    // A shelf's banner (06) and the end page's new story open Create with their child chosen.
    const [selectedChild, setSelectedChild] = useState<string>(() => {
        const childId: unknown = location.state?.childId;
        return typeof childId === 'string' ? childId : '';
    });

    // GEN 3.1, 3.2: a general story's age group (null: preset from the family),
    // and the length the parent picked (null: the age group's own).
    const [chosenGroup, setChosenGroup] = useState<string | null>(null);
    const [chosenLength, setChosenLength] = useState<number | null>(null);

    // The group the story is written for: the child's, from the birth year, or
    // for a general story the chosen one, else the family's average age.
    const child = familyChildren.find((c) => c.child_user_id === selectedChild);
    const ageGroup = !options ? undefined
        : selectedChild
            ? childGroup(options, child?.birth_year ?? null)
            : generalGroup(options, chosenGroup, familyChildren.map((c) => c.birth_year));
    const chapterCount = chosenLength ?? ageGroup?.chapters;
    // 27 says the group came from the children's ages until the parent chooses one.
    const ageFromFamily = chosenGroup === null && familyChildren.some((c) => ageOf(c.birth_year) !== null);
    // The age picker (27) sits in the page's history entry: the phone's back button closes it.
    const [ageSheet, openAgeSheet, closeAgeSheet] = useHistoryOverlay<true>('ageSheet');

    // Choosing a child or an age group selects its length (GEN 3.1).
    const chooseChild = (childId: string) => {
        setSelectedChild(childId);
        setChosenLength(null);
    };
    const chooseGroup = (groupId: string) => {
        setChosenGroup(groupId);
        setChosenLength(null);
        closeAgeSheet();
    };

    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const [isChildDropdownOpen, setIsChildDropdownOpen] = useState(false);
    const childDropdownRef = useRef<HTMLDivElement>(null);

    const [safetyAlertData, setSafetyAlertData] = useState<ValidationAlert | null>(null);

    const generateMutation = useGenerateStory();

    const { containerRef: turnstileRef, getToken } = useTurnstile();
    const [isStartingSession, setIsStartingSession] = useState(false);
    const { coolingDown, start: startCooldown } = useCooldown();

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
            if (childDropdownRef.current && !childDropdownRef.current.contains(event.target as Node)) {
                setIsChildDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleCreate = async () => {
        if (isStartingSession || coolingDown) return;
        if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
            try {
                await Notification.requestPermission();
            } catch (e) {
                console.warn("Notification permission error", e);
            }
        }

        // A visitor with no session gets an anonymous one first, with a
        // CAPTCHA (GEN 2.2 step 1, REG 4.1). A registered parent always has one.
        if (!isLoggedIn) {
            setIsStartingSession(true);
            const error = await ensureSession(getToken);
            setIsStartingSession(false);
            if (error) {
                if (error === 'E03') startCooldown();
                notifyError(error, { retry: RETRYABLE.has(error) ? () => void handleCreate() : undefined });
                return;
            }
        }

        const payload = {
            user_id: userId || null,
            story_brief: {
                selected_tags: selectedTrack ? [selectedTrack] : [],
                incident_description: freeText || null,
                created_for: selectedChild || null,
                ...(ageGroup && chapterCount !== undefined && {
                    age_group: selectedChild ? null : ageGroup.id,
                    chapter_count: chapterCount,
                }),
            }
        };

        generateMutation.mutate(payload, {
            onSuccess: (data) => {
                // A safety block never lands here: the server answers it as an
                // error, handled in onError below.
                // No parent signed in: the session is the anonymous one from
                // ensureSession, so the id the server made is a guest's, with or
                // without guest mode. Only signing in or registering marks a
                // parent (markSignedIn); a guest marked as one would be offered
                // parent-only actions that answer 403, like Save (LIB 4.2).
                if (!userId && data.user.user_id) {
                    const guestId = data.user.user_id;
                    deviceStore.local.set('user_id', guestId);
                    deviceStore.session.set('guest_mode', 'true');
                    deviceStore.session.set('guest_user_id', guestId);
                    window.dispatchEvent(new Event('auth_changed'));
                }

                const story = data.story;
                navigate(`/preview/${story.story_id}`, { state: { story } });

                if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState === 'hidden') {
                    const notif = new Notification(t('creation.loader.notificationBody') || t('creation.loader.notification'));
                    notif.onclick = () => {
                        window.focus();
                        notif.close();
                    };
                }
            },
            onError: (err: any) => {
                console.error("Story generation failed", err);
                const errorData = err?.response?.data;
                if (errorData?.status === 'blocked' && errorData?.safety_alert) {
                    setSafetyAlertData(errorData.validation);
                }
            }
        });
    };

    return {
        state: {
            isLoggedIn,
            children,
            selectedTrack,
            freeText,
            selectedChild,
            /** GEN 4.1: undefined until loaded, or when the options failed. */
            options,
            ageGroup,
            chapterCount,
            ageFromFamily,
            isAgeSheetOpen: ageSheet !== null,
            isDropdownOpen,
            isChildDropdownOpen,
            isPending: generateMutation.isPending,
            /** The anonymous sign-in runs, or E-03 holds the button. */
            isBlocked: isStartingSession || coolingDown,
            safetyAlertData
        },
        refs: {
            dropdownRef,
            childDropdownRef,
            turnstileRef
        },
        actions: {
            t,
            setSelectedTrack,
            setFreeText,
            setSelectedChild: chooseChild,
            setAgeGroup: chooseGroup,
            openAgeSheet: () => openAgeSheet(true),
            closeAgeSheet,
            setChapterCount: setChosenLength,
            setIsDropdownOpen,
            setIsChildDropdownOpen,
            handleCreate,
            setSafetyAlertData
        }
    };
}
