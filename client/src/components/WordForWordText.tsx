import { VERSE_DISPLAYS, type VerseDisplay } from "@/lib/verseScript";
import type { ReactNode } from "react";
import type { WordForWordEntry, WordForWordSource } from "@/lib/wordForWordGlossary";
import { useTranslation } from "@/i18n/LanguageContext";
import { useWordForWord } from "@/lib/wordForWordLoader";
import { LongPressTooltip } from "@/components/LongPressTooltip";

type WordForWordTriggerProps = {
  text: string;
  tooltipText?: string;
  entries: WordForWordEntry[];
  source?: WordForWordSource;
  children: ReactNode;
};

function WordForWordTrigger({ text, tooltipText = text, entries, source, children }: WordForWordTriggerProps) {
  const { copy } = useTranslation();
  const sourceLabel = source === "reference" ? copy.song.wordForWordSourceReference : source === "editorial" ? copy.song.wordForWordSourceEditorial : source === "glossary" ? copy.song.wordForWordSourceGlossary : null;
  return (
    <LongPressTooltip
      className="word-for-word-trigger"
      openOnHover={false}
      popupId={`word-for-word-${entries[0]?.id ?? text.replace(/\W+/g, "-")}`}
      popupLabel={`Word-for-word meaning of ${tooltipText}`}
      popup={(
        <>
          <span className="word-for-word-popup-term" translate="no">{tooltipText}</span>
          <span className="word-for-word-popup-meanings">
            {entries.map((entry) => <span key={entry.id}>{entry.meaning}</span>)}
          </span>
          {sourceLabel && <span className={`word-for-word-popup-source is-${source}`}>{sourceLabel}</span>}
        </>
      )}
    >
      {children}
    </LongPressTooltip>
  );
}

type WordForWordTextProps = {
  value: string;
  songTitle?: string;
  verseNumber?: number;
  songId?: string;
  verseId?: string;
  contextValue?: string;
  contextOffset?: number;
  sourceContextValue?: string;
  renderText?: (value: string, sourceOffset: number) => ReactNode;
  /** The letters the words are shown in; the glossary is looked up on the stored text. */
  display?: VerseDisplay;
};

export function WordForWordText({ value, songTitle, verseNumber, songId, verseId, contextValue, contextOffset, sourceContextValue, display = VERSE_DISPLAYS.latin, renderText = (text, offset) => display.slice(value, offset, offset + text.length) }: WordForWordTextProps) {
  const wordForWord = useWordForWord();
  const segments = wordForWord?.getWordForWordSegments(value, { songTitle, verseNumber, songId, verseId, contextValue, contextOffset, sourceContextValue }) ?? [{ text: value, entries: [] }];
  const showWhole = (text: string) => display.slice(text, 0, text.length);
  let sourceOffset = 0;
  return (
    <>
      {segments.map((segment, index) => {
        const offset = sourceOffset;
        sourceOffset += segment.text.length;
        return segment.entries.length ? (
          <WordForWordTrigger key={`${segment.text}-${index}`} text={segment.text} tooltipText={showWhole(segment.tooltipText ?? segment.text)} entries={segment.entries} source={segment.source}>
            {renderText(segment.text, offset)}
          </WordForWordTrigger>
        ) : <span key={`${segment.text}-${index}`}>{renderText(segment.text, offset)}</span>;
      })}
    </>
  );
}
