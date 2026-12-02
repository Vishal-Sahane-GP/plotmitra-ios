import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { BRAND_BLUE, OTP_LENGTH } from '@/lib/config';
import { fonts } from '@/lib/fonts';

export type OtpInputHandle = { focus: () => void; clear: () => void };

type Props = {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  error?: boolean;
};

/**
 * One real TextInput behind N boxes. Unlike one input per digit, this keeps
 * the keyboard steady between digits and lets Android's SMS autofill and
 * paste fill the whole code at once.
 */
export const OtpInput = forwardRef<OtpInputHandle, Props>(function OtpInput(
  { value, onChange, onComplete, error },
  ref,
) {
  const input = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);

  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    clear: () => onChange(''),
  }));

  const handleChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, OTP_LENGTH);
    onChange(digits);
    if (digits.length === OTP_LENGTH) onComplete?.(digits);
  };

  return (
    <Pressable onPress={() => input.current?.focus()} accessibilityLabel={`${OTP_LENGTH}-digit code`}>
      <View style={styles.row}>
        {Array.from({ length: OTP_LENGTH }, (_, i) => {
          const active = focused && (i === value.length || (i === OTP_LENGTH - 1 && value.length === OTP_LENGTH));
          return (
            <View
              key={i}
              style={[styles.box, active && styles.boxActive, error && styles.boxError]}
            >
              <Text style={styles.digit}>{value[i] ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        importantForAutofill="yes"
        maxLength={OTP_LENGTH}
        caretHidden
        style={styles.hidden}
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  box: {
    flex: 1,
    height: 56,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  boxActive: { borderColor: BRAND_BLUE, borderWidth: 2 },
  boxError: { borderColor: '#ef4444' },
  digit: { fontSize: 24, fontFamily: fonts.semibold, color: '#111827' },
  // Kept on screen (not display:none) so focus and autofill still work
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
