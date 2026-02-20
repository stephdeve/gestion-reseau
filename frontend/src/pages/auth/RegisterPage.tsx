import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  Box,
  Button,
  FormControl,
  FormLabel,
  Input,
  InputGroup,
  InputRightElement,
  Stack,
  Text,
  useColorModeValue,
  useToast,
  VStack,
  Heading,
  Checkbox,
  Divider,
  HStack,
  FormErrorMessage,
} from '@chakra-ui/react';
import { FaEye, FaEyeSlash, FaArrowLeft } from 'react-icons/fa';

const RegisterPage: React.FC = () => {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{
    username?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    acceptTerms?: string;
    general?: string;
  }>({});
  
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const validateForm = () => {
    const newErrors: typeof errors = {};
    
    if (!formData.username.trim()) {
      newErrors.username = 'Le nom d\'utilisateur est requis';
    } else if (formData.username.length < 3) {
      newErrors.username = 'Le nom d\'utilisateur doit contenir au moins 3 caractères';
    }
    
    if (!formData.email) {
      newErrors.email = 'L\'email est requis';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Veuillez entrer un email valide';
    }
    
    if (!formData.password) {
      newErrors.password = 'Le mot de passe est requis';
    } else if (formData.password.length < 6) {
      newErrors.password = 'Le mot de passe doit contenir au moins 6 caractères';
    }
    
    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Les mots de passe ne correspondent pas';
    }
    
    if (!formData.acceptTerms) {
      newErrors.acceptTerms = 'Vous devez accepter les conditions d\'utilisation';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    try {
      setIsLoading(true);
      
      await register({
        username: formData.username,
        email: formData.email,
        password: formData.password,
      });
      
      // Rediriger vers la page d'accueil après l'inscription réussie
      navigate('/');
      
      toast({
        title: 'Inscription réussie',
        description: 'Votre compte a été créé avec succès !',
        status: 'success',
        duration: 5000,
        isClosable: true,
      });
    } catch (error: any) {
      console.error('Erreur lors de l\'inscription:', error);
      const message =
        error?.response?.data?.error?.message ||
        error?.response?.data?.detail?.message ||
        error?.response?.data?.detail ||
        error?.message ||
        'Une erreur est survenue lors de l\'inscription.';

      setErrors({ general: message });

      toast({
        title: 'Erreur d\'inscription',
        description: message,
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
        maxW="lg"
        bg={useColorModeValue('white', 'gray.800')}
        rounded="lg"
        shadow="lg"
        p={8}
      >
        <VStack spacing={6} align="stretch">
          <Box>
            <Button
              as={Link}
              to="/login"
              variant="ghost"
              leftIcon={<FaArrowLeft />}
              mb={4}
              size="sm"
              pl={0}
            >
              Retour à la connexion
            </Button>
            
            <Heading as="h1" size="xl" mb={2}>
              Créer un compte
            </Heading>
            <Text color={useColorModeValue('gray.600', 'gray.400')}>
              Rejoignez notre communauté dès aujourd'hui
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
              <FormControl id="username" isInvalid={!!errors.username}>
                <FormLabel>Nom d'utilisateur</FormLabel>
                <Input
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  placeholder="Votre pseudo"
                  size="lg"
                />
                <FormErrorMessage>{errors.username}</FormErrorMessage>
              </FormControl>

              <FormControl id="email" isInvalid={!!errors.email}>
                <FormLabel>Adresse email</FormLabel>
                <Input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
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
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="••••••••"
                    autoComplete="new-password"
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

              <FormControl id="confirmPassword" isInvalid={!!errors.confirmPassword}>
                <FormLabel>Confirmer le mot de passe</FormLabel>
                <InputGroup size="lg">
                  <Input
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="••••••••"
                    autoComplete="new-password"
                  />
                  <InputRightElement>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      _hover={{ bg: 'transparent' }}
                      _active={{ bg: 'transparent' }}
                    >
                      {showConfirmPassword ? <FaEyeSlash /> : <FaEye />}
                    </Button>
                  </InputRightElement>
                </InputGroup>
                <FormErrorMessage>{errors.confirmPassword}</FormErrorMessage>
              </FormControl>

              <FormControl isInvalid={!!errors.acceptTerms}>
                <Checkbox
                  name="acceptTerms"
                  isChecked={formData.acceptTerms}
                  onChange={handleChange}
                  colorScheme="blue"
                  size="md"
                >
                  J'accepte les{' '}
                  <Button
                    as="a"
                    href="/terms"
                    variant="link"
                    colorScheme="blue"
                    size="sm"
                    onClick={(e) => {
                      e.preventDefault();
                      // TODO: Afficher les conditions d'utilisation
                      toast({
                        title: 'Conditions d\'utilisation',
                        description: 'Les conditions d\'utilisation seront affichées ici.',
                        status: 'info',
                        duration: 3000,
                        isClosable: true,
                      });
                    }}
                  >
                    conditions d'utilisation
                  </Button>
                </Checkbox>
                <FormErrorMessage>{errors.acceptTerms}</FormErrorMessage>
              </FormControl>

              <Button
                type="submit"
                colorScheme="blue"
                size="lg"
                w="100%"
                mt={4}
                isLoading={isLoading}
                loadingText="Création du compte..."
              >
                Créer mon compte
              </Button>
            </VStack>
          </form>

          <Divider my={4} />

          <HStack justify="center" mt={4}>
            <Text color={useColorModeValue('gray.600', 'gray.400')}>
              Vous avez déjà un compte ?
            </Text>
            <Button
              as={Link}
              to="/login"
              variant="link"
              colorScheme="blue"
              fontWeight="semibold"
            >
              Se connecter
            </Button>
          </HStack>
        </VStack>
      </Box>
    </Box>
  );
};

export default RegisterPage;
