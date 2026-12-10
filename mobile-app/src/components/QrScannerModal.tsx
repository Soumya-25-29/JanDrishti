import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi } from '../api';

interface Props {
  visible: boolean;
  onClose: () => void;
  onProjectFound: (projectId: string) => void;
}

export function extractProjectCode(rawData: string): string {
  const trimmed = rawData.trim();
  if (!trimmed) return '';

  // Matches jandrishti://project/JD-2026-001 or https://.../project/JD-2026-001
  const match = trimmed.match(/(?:project\/|code=)([A-Za-z0-9-]+)$/i);
  if (match && match[1]) return match[1].trim();

  // Fallback if a URL or plain project code was encoded
  const parts = trimmed.split('/').filter(Boolean);
  return parts[parts.length - 1] || trimmed;
}

export default function QrScannerModal({ visible, onClose, onProjectFound }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setLocked(false);
      setStatusText(null);
      if (permission && !permission.granted && permission.canAskAgain) {
        requestPermission();
      }
    }
  }, [visible, permission, requestPermission]);

  const handleBarCodeScanned = async (result: BarcodeScanningResult) => {
    if (locked) return;
    setLocked(true);

    const code = extractProjectCode(result.data || '');
    if (!code) {
      setStatusText('Empty QR code detected. Try scanning a JanDrishti project QR.');
      return;
    }

    setStatusText(`Looking up ${code}...`);
    try {
      const data = await mobileApi.getProjectDetail(code);
      onClose();
      onProjectFound(data.project.id);
    } catch (err) {
      setStatusText(
        err instanceof Error
          ? `Could not find project "${code}" (${err.message}).`
          : `Could not find project "${code}".`
      );
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Scan Project Signboard QR</Text>
            <Text style={styles.subtitle}>Point camera at a JanDrishti project QR code</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {!permission ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#818CF8" />
            <Text style={styles.infoText}>Checking camera permission...</Text>
          </View>
        ) : !permission.granted ? (
          <View style={styles.center}>
            <Ionicons name="camera-outline" size={48} color="#94A3B8" />
            <Text style={styles.infoText}>
              Camera permission is needed to scan project QR codes.
            </Text>
            <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
              <Text style={styles.permBtnText}>Grant Camera Access</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={locked ? undefined : handleBarCodeScanned}
            />

            <View style={styles.overlay}>
              <View style={styles.scanFrame} />
              <Text style={styles.scanHint}>
                Align the QR code from the Govt Dashboard or site board inside the box
              </Text>
            </View>

            {statusText && (
              <View style={styles.statusBanner}>
                <Text style={styles.statusBannerText}>{statusText}</Text>
                {locked && (
                  <TouchableOpacity
                    style={styles.retryBtn}
                    onPress={() => {
                      setLocked(false);
                      setStatusText(null);
                    }}
                  >
                    <Text style={styles.retryBtnText}>Scan Again</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 48,
    paddingBottom: 14,
    paddingHorizontal: 16,
    backgroundColor: '#1E293B',
  },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  subtitle: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  closeBtn: { padding: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  infoText: { color: '#CBD5E1', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  permBtn: {
    marginTop: 8,
    backgroundColor: '#4F46E5',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  permBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  cameraWrap: { flex: 1, position: 'relative' },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  scanFrame: {
    width: 240,
    height: 240,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#818CF8',
    backgroundColor: 'rgba(15, 23, 42, 0.12)',
  },
  scanHint: {
    marginTop: 18,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  statusBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 28,
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    gap: 10,
  },
  statusBannerText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  retryBtn: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
