import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  Box,
  Button,
  Input,
  InputGroup,
  InputRightElement,
  FormControl,
  FormLabel,
  FormErrorMessage,
  useToast,
  useColorModeValue,
  Divider,
  Text,
  VStack,
  HStack,
  Heading,
} from '@chakra-ui/react';
import { FaGoogle, FaGithub, FaEye, FaEyeSlash } from 'react-icons/fa';

const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; general?: string }>({});
  
  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation des champs
    const newErrors: { email?: string; password?: string } = {};
    
    if (!email) {
      newErrors.email = 'L\'email est requis';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'Veuillez entrer un email valide';
    }
    
    if (!password) {
      newErrors.password = 'Le mot de passe est requis';
    } else if (password.length < 6) {
      newErrors.password = 'Le mot de passe doit contenir au moins 6 caractères';
    }
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    try {
      setIsLoading(true);
      setErrors({});
      
      await login({ email, password });
      
      // Rediriger vers la page d'accueil après la connexion réussie
      navigate('/');
      
      toast({
        title: 'Connexion réussie',
        description: 'Vous êtes maintenant connecté.',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
    } catch (error: any) {
      console.error('Erreur de connexion:', error);
      
      setErrors({
        general: error.response?.data?.error?.message || 'Échec de la connexion. Veuillez réessayer.'
      });
      
      toast({
        title: 'Erreur de connexion',
        description: error.response?.data?.error?.message || 'Une erreur est survenue lors de la connexion.',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Box
      minH="100vh"
      bg={useColorModeValue('gray.50', 'gray.900')}
      display="flex"
      alignItems="center"
      justifyContent="center"
      p={4}
    >
      <Box
        w="100%"
        maxW="md"
        bg={useColorModeValue('white', 'gray.800')}
        rounded="lg"
        shadow="lg"
        p={8}
      >
        <VStack spacing={6} align="stretch">
          <Box textAlign="center">
            <Heading as="h1" size="xl" mb={2}>Se connecter</Heading>
            <Text color={useColorModeValue('gray.600', 'gray.400')}>
              Entrez vos identifiants pour accéder à votre compte
            </Text>
          </Box>

          {errors.general && (
            <Box
              p={3}
              bg="red.50"
              borderLeft="4px"
              borderColor="red.500"
              color="red.700"
              rounded="md"
              fontSize="sm"
            >
              {errors.general}
            </Box>
          )}

          <form onSubmit={handleSubmit}>
            <VStack spacing={4}>
              <FormControl id="email" isInvalid={!!errors.email}>
                <FormLabel>Adresse email</FormLabel>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="votre@email.com"
                  autoComplete="email"
                  size="lg"
                />
                <FormErrorMessage>{errors.email}</FormErrorMessage>
              </FormControl>

              <FormControl id="password" isInvalid={!!errors.password}>
                <FormLabel>Mot de passe</FormLabel>
                <InputGroup size="lg">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                  <InputRightElement>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowPassword(!showPassword)}
                      _hover={{ bg: 'transparent' }}
                      _active={{ bg: 'transparent' }}
                    >
                      {showPassword ? <FaEyeSlash /> : <FaEye />}
                    </Button>
                  </InputRightElement>
                </InputGroup>
                <FormErrorMessage>{errors.password}</FormErrorMessage>
              </FormControl>

              <Box w="100%" textAlign="right">
                <Button as={Link} to="/forgot-password" variant="link" colorScheme="blue" size="sm">
                  Mot de passe oublié ?
                </Button>
              </Box>

              <Button
                type="submit"
                colorScheme="blue"
                size="lg"
                w="100%"
                isLoading={isLoading}
                loadingText="Connexion..."
              >
                Se connecter
              </Button>
            </VStack>
          </form>

          <Divider my={4} />

          <VStack spacing={4}>
            <Button w="100%" variant="outline" leftIcon={<FaGoogle />}>
              Continuer avec Google
            </Button>

            <Button w="100%" variant="outline" leftIcon={<FaGithub />}>
              Continuer avec GitHub
            </Button>
          </VStack>

          <HStack justify="center" mt={4}>
            <Text color={useColorModeValue('gray.600', 'gray.400')}>Pas encore de compte ?</Text>
            <Button as={Link} to="/register" variant="link" colorScheme="blue" fontWeight="semibold">
              S'inscrire
            </Button>
          </HStack>
        </VStack>
      </Box>
    </Box>
  );
};

export default LoginPage;
