import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Container,
  Flex,
  Heading,
  Text,
  VStack,
  useColorModeValue,
} from '@chakra-ui/react';
import { FiArrowLeft, FiHome } from 'react-icons/fi';

const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();
  const textColor = useColorModeValue('gray.600', 'gray.300');
  const bgGradient = useColorModeValue(
    'linear(to-r, brand.400, brand.500, brand.600)',
    'linear(to-r, brand.300, brand.400, brand.500)'
  );

  return (
    <Flex
      minH="100vh"
      align="center"
      justify="center"
      bg={useColorModeValue('gray.50', 'gray.900')}
      px={4}
    >
      <Container maxW="container.md" textAlign="center">
        <Box
          as="span"
          display="inline-block"
          fontSize={{ base: '6rem', md: '8rem' }}
          fontWeight="bold"
          lineHeight="1"
          color={useColorModeValue('gray.200', 'gray.700')}
          mb={4}
          position="relative"
          _after={{
            content: '"404"',
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            bgGradient: bgGradient,
            bgClip: 'text',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          404
        </Box>
        
        <Heading as="h1" size="xl" mb={4}>
          Oups ! Page non trouvée
        </Heading>
        
        <Text fontSize="lg" color={textColor} mb={8} maxW="2xl" mx="auto">
          Désolé, nous n'avons pas trouvé la page que vous recherchez. Elle a peut-être été déplacée ou supprimée.
        </Text>
        
        <VStack spacing={4} maxW="xs" mx="auto">
          <Button
            leftIcon={<FiArrowLeft />}
            colorScheme="blue"
            size="lg"
            width="100%"
            onClick={() => navigate(-1)}
          >
            Retour
          </Button>
          
          <Button
            leftIcon={<FiHome />}
            variant="outline"
            size="lg"
            width="100%"
            onClick={() => navigate('/')}
          >
            Page d'accueil
          </Button>
        </VStack>
        
        <Box mt={12} pt={6} borderTopWidth="1px" borderColor={useColorModeValue('gray.200', 'gray.700')}>
          <Text fontSize="sm" color={textColor}>
            Si vous pensez qu'il s'agit d'une erreur, veuillez contacter le support.
          </Text>
        </Box>
      </Container>
    </Flex>
  );
};

export default NotFoundPage;
