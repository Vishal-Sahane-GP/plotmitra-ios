import { Fragment } from 'react';
import { Linking, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { fonts } from '@/lib/fonts';
import type { Block, LegalDocData, Run } from './types';

/**
 * Draws a Terms / Privacy document in the layout of the website's Terms page:
 * red PLOTMITRA label, title, details block, red line, Contents box, numbered sections.
 */

const RED = '#e3262d';
const INK = '#1f2937';
const LINK = '#1d4ed8';
const GREY_BG = '#f5f6f8';
const LINE = '#e6e9ee';

// Plain emails / web addresses inside text (e.g. the Privacy "Contact Us" lines) are tappable too
const AUTO_LINK = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+|https?:\/\/[^\s]+)/g;

const open = (href: string) => { Linking.openURL(href).catch(() => {}); };

function RunText({ run }: { run: Run }) {
  if (run.href) {
    return <Text style={s.link} onPress={() => open(run.href!)} suppressHighlighting>{run.t}</Text>;
  }
  if (run.bold) return <Text style={s.bold}>{run.t}</Text>;
  const parts = run.t.split(AUTO_LINK);
  if (parts.length === 1) return <>{run.t}</>;
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1
        ? <Text key={i} style={s.link} onPress={() => open(p.includes('@') && !p.startsWith('http') ? `mailto:${p}` : p)} suppressHighlighting>{p}</Text>
        : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

function Runs({ runs, style }: { runs: Run[]; style?: object }) {
  return <Text style={[s.p, style]}>{runs.map((r, i) => <RunText key={i} run={r} />)}</Text>;
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case 'p':
      return <Runs runs={block.runs} />;
    case 'meta':
      return <Runs runs={block.runs} style={s.meta} />;
    case 'clause':
      return (
        <View style={s.clause}>
          <Text style={[s.p, s.num]}>{block.num}</Text>
          <Runs runs={block.runs} style={{ flex: 1 }} />
        </View>
      );
    case 'ul':
    case 'ol':
      return (
        <View style={s.list}>
          {block.items.map((item, i) => (
            <View key={i} style={s.li}>
              <Text style={[s.p, s.marker]}>{block.kind === 'ol' ? `${i + 1}.` : '•'}</Text>
              <Runs runs={item} style={{ flex: 1, marginBottom: 0 }} />
            </View>
          ))}
        </View>
      );
  }
}

export function LegalDocument({ doc, onSectionLayout, onContentsPress }: {
  doc: LegalDocData;
  /** y of each section inside the document, for the Contents jumps */
  onSectionLayout: (id: string, y: number) => void;
  onContentsPress: (id: string) => void;
}) {
  return (
    <View style={s.main}>
      <View style={s.header}>
        <Text style={s.brand}>{doc.brand}</Text>
        <Text style={s.h1}>{doc.title}</Text>
        {doc.subtitles.map((t) => <Text key={t} style={s.subtitle}>{t}</Text>)}
        {doc.meta.length > 0 && <Runs runs={doc.meta} style={s.meta} />}
      </View>

      <View style={s.nav}>
        <Text style={s.navTitle}>Contents</Text>
        {doc.sections.map((sec) => (
          <Pressable key={sec.id} onPress={() => onContentsPress(sec.id)} hitSlop={{ top: 3, bottom: 3 }}
            style={({ pressed }) => [s.navItem, pressed && { opacity: 0.5 }]}>
            <Text style={s.navText}>{sec.title}</Text>
          </Pressable>
        ))}
      </View>

      {doc.sections.map((sec) => (
        <View key={sec.id} style={[s.section, sec.declaration && s.declaration]}
          onLayout={(e: LayoutChangeEvent) => onSectionLayout(sec.id, e.nativeEvent.layout.y)}>
          <Text style={s.h2}>{sec.title}</Text>
          {sec.blocks.map((b, i) => <BlockView key={i} block={b} />)}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  // website: main { padding: 24px 18px 36px } on phones
  main: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 36, backgroundColor: '#fff' },
  header: { borderBottomWidth: 3, borderBottomColor: RED, paddingBottom: 12 },
  brand: { color: RED, fontFamily: fonts.bold, fontSize: 15, letterSpacing: 1.2, marginBottom: 6 },
  h1: { fontSize: 25, lineHeight: 31, fontFamily: fonts.extrabold, color: INK, marginBottom: 12 },
  subtitle: { fontSize: 15, lineHeight: 22, fontFamily: fonts.bold, color: INK, marginBottom: 4 },
  meta: { marginTop: 4, marginBottom: 0 },
  nav: { marginTop: 24, padding: 16, backgroundColor: GREY_BG, borderRadius: 8 },
  navTitle: { fontSize: 17, fontFamily: fonts.bold, color: INK, marginBottom: 10 },
  navItem: { paddingVertical: 4 },
  navText: { fontSize: 13, lineHeight: 18, fontFamily: fonts.semibold, color: LINK },
  section: { paddingTop: 28 },
  declaration: { marginTop: 12, borderTopWidth: 1, borderTopColor: LINE },
  h2: { fontSize: 17, lineHeight: 23, fontFamily: fonts.bold, color: INK, marginBottom: 12 },
  p: { fontSize: 15, lineHeight: 24, fontFamily: fonts.regular, color: INK, marginBottom: 12 },
  bold: { fontFamily: fonts.bold },
  link: { color: LINK, textDecorationLine: 'underline' },
  // website: .clause { grid-template-columns: 3.2em 1fr } with a semibold number
  clause: { flexDirection: 'row' },
  num: { width: 48, fontFamily: fonts.semibold },
  list: { marginBottom: 12, paddingLeft: 6 },
  li: { flexDirection: 'row', marginBottom: 6 },
  marker: { width: 22, marginBottom: 0 },
});
