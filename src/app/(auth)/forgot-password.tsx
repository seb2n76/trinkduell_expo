import React, { useState } from "react";
import { View, Text, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { apiService } from "@/services/api";
import { triggerHaptic } from "@/services/haptics";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { Button, StickerSurface, TextField, useStickerShadow } from "@/components/ui";

type Step = "request" | "reset" | "done";

export default function ForgotPasswordScreen() {
  const c = useThemeColors();
  const shadowStyle = useStickerShadow(2);
  const router = useRouter();
  const [step, setStep] = useState<Step>("request");

  const [email, setEmail] = useState("");
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestReset = async () => {
    if (!email.trim()) {
      await triggerHaptic("error");
      setError("Bitte gib deine E-Mail-Adresse ein.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await triggerHaptic("success");
      const res = await apiService.forgotPassword(email.trim());
      setInfoMessage(res.message || null);
      setStep("reset");
    } catch (e: unknown) {
      await triggerHaptic("error");
      setError(e instanceof Error ? e.message : "E-Mail konnte nicht gesendet werden.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!code.trim() || !newPassword || !confirmPassword) {
      await triggerHaptic("error");
      setError("Bitte fülle alle Felder aus.");
      return;
    }
    if (newPassword !== confirmPassword) {
      await triggerHaptic("error");
      setError("Die Passwörter stimmen nicht überein.");
      return;
    }
    if (newPassword.length < 8) {
      await triggerHaptic("error");
      setError("Das Passwort muss mindestens 8 Zeichen lang sein.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await apiService.resetPassword(email.trim(), code.trim(), newPassword);
      await triggerHaptic("success");
      setStep("done");
    } catch (e: unknown) {
      await triggerHaptic("error");
      setError(e instanceof Error ? e.message : "Passwort konnte nicht zurückgesetzt werden.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-bg"
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View className="flex-1 justify-center px-6 py-12 w-full max-w-md self-center">
          <TouchableOpacity
            onPress={() => {
              triggerHaptic("light");
              router.back();
            }}
            accessibilityLabel="Zurück"
            className="w-11 h-11 rounded-full items-center justify-center mb-6"
            style={[shadowStyle, { backgroundColor: c.surface }]}
          >
            <Ionicons name="arrow-back" size={20} color={c.content} />
          </TouchableOpacity>

          <View className="mb-6">
            <StickerSurface
              tone="sun"
              radius="sticker"
              tilt={-2}
              className="w-14 h-14 items-center justify-center mb-4"
            >
              <Ionicons name="key" size={28} color={c.onSticker} />
            </StickerSurface>
            <Text className="text-content font-display-bold text-3xl">Passwort vergessen?</Text>
            <Text className="text-content-muted font-body-medium text-sm mt-1.5 leading-relaxed">
              {step === "request" && "Passiert den Besten. Gib deine E-Mail ein und wir schicken dir einen Code."}
              {step === "reset" && "Code eingeben, neues Passwort setzen, weiter geht’s."}
              {step === "done" && "Dein neues Passwort steht. Du kannst dich wieder anmelden."}
            </Text>
          </View>

          {error ? (
            <StickerSurface tone="surface" shadow={2} className="p-3.5 mb-4 flex-row items-center">
              <Ionicons name="alert-circle" size={20} color={c.danger} />
              <Text className="text-danger font-body-semibold text-sm flex-1 ml-2.5">{error}</Text>
            </StickerSurface>
          ) : null}

          {step === "request" && (
            <View>
              <TextField
                label="Deine E-Mail-Adresse"
                icon="mail"
                placeholder="dein.name@domain.de"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                editable={!loading}
                containerClassName="mb-5"
              />

              <Button
                label="Code anfordern"
                loading={loading}
                onPress={handleRequestReset}
              />
            </View>
          )}

          {step === "reset" && (
            <View>
              {infoMessage ? (
                <StickerSurface tone="sky" shadow={2} className="p-4 mb-5">
                  <Text className="font-body-semibold text-sm leading-5" style={{ color: c.onSticker }}>
                    {infoMessage}
                  </Text>
                </StickerSurface>
              ) : null}

              <TextField
                label="Reset-Code"
                icon="keypad"
                placeholder="6-stelliger Code"
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                maxLength={6}
                editable={!loading}
                containerClassName="mb-4"
              />

              <TextField
                label="Neues Passwort"
                icon="lock-closed"
                placeholder="Mindestens 8 Zeichen"
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                autoCapitalize="none"
                editable={!loading}
                containerClassName="mb-4"
              />

              <TextField
                label="Neues Passwort bestätigen"
                icon="lock-closed"
                placeholder="Nochmal eingeben"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                autoCapitalize="none"
                editable={!loading}
                containerClassName="mb-5"
              />

              <Button
                label="Passwort zurücksetzen"
                loading={loading}
                onPress={handleResetPassword}
              />
            </View>
          )}

          {step === "done" && (
            <StickerSurface tone="mint" radius="sheet" className="p-6 items-center">
              <Ionicons name="checkmark-circle" size={44} color={c.onSticker} />
              <Text
                className="font-display-bold text-2xl mt-3 mb-1.5 text-center"
                style={{ color: c.onSticker }}
              >
                Passwort geändert!
              </Text>
              <Text
                className="font-body-medium text-sm text-center mb-6 leading-relaxed"
                style={{ color: c.onSticker }}
              >
                Du kannst dich jetzt mit deinem neuen Passwort anmelden.
              </Text>

              <Button
                label="Zurück zum Login"
                variant="neutral"
                onPress={() => {
                  triggerHaptic("light");
                  router.replace("/(auth)/login");
                }}
              />
            </StickerSurface>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
