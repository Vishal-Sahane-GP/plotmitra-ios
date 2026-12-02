import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { BRAND_BLUE } from '@/lib/config';
import { fonts } from '@/lib/fonts';

/**
 * Tick box + sentence (login screen and the Terms consent card). Tapping either toggles it;
 * links inside the sentence (<Text onPress>, styled with consentStyles.link) open their page instead.
 */
export function ConsentCheckbox({ checked, onToggle, disabled, required, children }: {
  checked: boolean; onToggle: () => void; disabled?: boolean;
  /** Must be ticked to continue: sentence shown bold dark (no "(required)" label) */
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <Pressable onPress={onToggle} disabled={disabled} style={consentStyles.row} hitSlop={4}
      accessibilityRole="checkbox" accessibilityState={{ checked, disabled }}
      accessibilityHint={required ? 'Required' : 'Optional'}>
      <View style={[consentStyles.box, checked && consentStyles.boxOn]}>
        {checked && <Check size={14} color="#fff" strokeWidth={3} />}
      </View>
      <Text style={[consentStyles.text, required && consentStyles.required]}>{children}</Text>
    </Pressable>
  );
}

export type LegalDoc = 'terms' | 'privacy';

/** The three consent boxes, same wording on the login screen and the consent card */
export function ConsentBoxes({ terms, data, offers, onTerms, onData, onOffers, onOpenLegal, disabled }: {
  terms: boolean; data: boolean; offers: boolean;
  onTerms: () => void; onData: () => void; onOffers: () => void;
  onOpenLegal: (doc: LegalDoc) => void;
  disabled?: boolean;
}) {
  const link = (doc: LegalDoc, label: string) => (
    <Text style={consentStyles.link} onPress={disabled ? undefined : () => onOpenLegal(doc)} suppressHighlighting>{label}</Text>
  );
  return (
    <>
      {/* Required boxes: whole sentence bold dark; the optional one stays regular grey */}
      <ConsentCheckbox checked={terms} onToggle={onTerms} disabled={disabled} required>
        I agree to the {link('terms', 'Terms & Conditions')} and {link('privacy', 'Privacy Policy')}.
      </ConsentCheckbox>
      <ConsentCheckbox checked={data} onToggle={onData} disabled={disabled} required>
        I understand that PlotMitra&apos;s information is approximate and for reference only, and I will verify it
        with the respective authority before making any decision.
      </ConsentCheckbox>
      <ConsentCheckbox checked={offers} onToggle={onOffers} disabled={disabled}>
        Send me product updates and offers by WhatsApp or SMS.
      </ConsentCheckbox>
    </>
  );
}

export const consentStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  box: {
    width: 20, height: 20, marginTop: 1, borderRadius: 5, borderWidth: 1.5, borderColor: '#9ca3af',
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff',
  },
  boxOn: { backgroundColor: BRAND_BLUE, borderColor: BRAND_BLUE },
  text: { flex: 1, fontSize: 12.5, lineHeight: 18, fontFamily: fonts.regular, color: '#4b5563' },
  link: { fontFamily: fonts.semibold, color: BRAND_BLUE, textDecorationLine: 'underline' },
  // Required boxes: whole sentence bold dark black
  required: { fontFamily: fonts.bold, color: '#111827' },
});
