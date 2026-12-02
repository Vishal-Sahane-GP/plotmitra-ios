import { Redirect } from 'expo-router';
import { useAuth } from '@/auth/AuthContext';

export default function Index() {
  const { showWelcome } = useAuth();
  return <Redirect href={showWelcome ? '/welcome' : '/map'} />;
}
