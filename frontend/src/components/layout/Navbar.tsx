import React, { useState } from 'react';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Flex,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  Avatar,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  MenuDivider,
  Badge,
  useColorMode,
  useColorModeValue,
  Icon,
  Text,
  HStack,
  VStack,
  useDisclosure,
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
  Button,
} from '@chakra-ui/react';
import {
  FiMenu,
  FiSearch,
  FiBell,
  FiSun,
  FiMoon,
  FiMessageSquare,
  FiUser,
  FiSettings,
  FiLogOut,
  FiPlus,
} from 'react-icons/fi';
import { useAuth } from '../../contexts/AuthContext';

interface NavbarProps {
  onOpenSidebar?: () => void;
  showSidebarButton?: boolean;
}

const Navbar: React.FC<NavbarProps> = ({ onOpenSidebar, showSidebarButton = true }) => {
  const { user, logout } = useAuth();
  const { colorMode, toggleColorMode } = useColorMode();
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const { isOpen, onOpen, onClose } = useDisclosure();

  const bg = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.700');
  const inputBg = useColorModeValue('gray.100', 'gray.700');
  const userMenuBg = useColorModeValue('white', 'gray.700');
  const userMenuBorder = useColorModeValue('gray.200', 'gray.600');

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Erreur lors de la déconnexion:', error);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      // TODO: Implémenter la recherche
      console.log('Recherche:', searchQuery);
    }
  };

  return (
    <Box
      as="header"
      position="fixed"
      top={0}
      left={0}
      right={0}
      zIndex="sticky"
      bg={bg}
      borderBottomWidth="1px"
      borderColor={borderColor}
      px={{ base: 4, md: 6 }}
      py={2}
    >
      <Flex h={16} alignItems="center" justifyContent="space-between">
        {/* Bouton du menu latéral (mobile) */}
        <HStack spacing={4}>
          {showSidebarButton && (
            <IconButton
              display={{ base: 'flex', md: 'none' }}
              onClick={onOpenSidebar}
              icon={<FiMenu />}
              aria-label="Ouvrir le menu"
              variant="ghost"
            />
          )}
          
          {/* Logo */}
          <Box
            as={RouterLink}
            to="/"
            fontWeight="bold"
            fontSize="xl"
            color={useColorModeValue('brand.600', 'brand.300')}
            _hover={{ textDecoration: 'none' }}
          >
            Messenger
          </Box>
        </HStack>

        {/* Barre de recherche (masquée sur mobile) */}
        <Box
          as="form"
          onSubmit={handleSearch}
          flex="1"
          maxW={{ base: 'none', md: '400px' }}
          mx={{ base: 0, md: 4 }}
          display={{ base: 'none', md: 'block' }}
        >
          <InputGroup>
            <InputLeftElement pointerEvents="none" color="gray.500">
              <FiSearch />
            </InputLeftElement>
            <Input
              type="text"
              placeholder="Rechercher des conversations..."
              bg={inputBg}
              border="none"
              _focus={{ bg: 'white', shadow: 'sm' }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </InputGroup>
        </Box>

        {/* Actions de l'utilisateur */}
        <HStack spacing={{ base: 2, md: 4 }}>
          {/* Bouton de recherche (mobile) */}
          <IconButton
            display={{ base: 'flex', md: 'none' }}
            icon={<FiSearch />}
            aria-label="Rechercher"
            variant="ghost"
            onClick={onOpen}
          />
          
          {/* Bouton de changement de thème */}
          <IconButton
            aria-label="Changer de thème"
            icon={colorMode === 'light' ? <FiMoon /> : <FiSun />}
            onClick={toggleColorMode}
            variant="ghost"
          />
          
          {/* Bouton des notifications */}
          <Box position="relative">
            <IconButton
              aria-label="Notifications"
              icon={<FiBell />}
              variant="ghost"
              position="relative"
            />
            <Badge
              colorScheme="red"
              borderRadius="full"
              position="absolute"
              top={1}
              right={1}
              fontSize="xs"
              px={1.5}
              py={0.5}
              display="flex"
              alignItems="center"
              justifyContent="center"
            >
              3
            </Badge>
          </Box>
          
          {/* Menu utilisateur */}
          <Menu>
            <MenuButton
              as={Button}
              variant="ghost"
              px={2}
              py={2}
              _hover={{ bg: 'transparent' }}
              _active={{ bg: 'transparent' }}
            >
              <HStack spacing={3}>
                <Avatar
                  size="sm"
                  name={user?.username}
                  src={user?.avatar}
                  bg={useColorModeValue('brand.500', 'brand.400')}
                  color="white"
                />
                <VStack
                  display={{ base: 'none', md: 'flex' }}
                  alignItems="flex-start"
                  spacing={0}
                  mr={2}
                >
                  <Text fontSize="sm" fontWeight="medium">
                    {user?.username}
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    En ligne
                  </Text>
                </VStack>
              </HStack>
            </MenuButton>
            <MenuList
              zIndex="dropdown"
              minW="240px"
              bg={userMenuBg}
              borderColor={userMenuBorder}
              py={0}
              overflow="hidden"
            >
              <Box px={4} py={3} borderBottomWidth="1px" borderColor={userMenuBorder}>
                <Text fontWeight="medium">{user?.username}</Text>
                <Text fontSize="sm" color="gray.500" isTruncated>
                  {user?.email}
                </Text>
              </Box>
              
              <MenuItem py={2.5} icon={<FiUser size={18} />}>
                Mon profil
              </MenuItem>
              <MenuItem py={2.5} icon={<FiMessageSquare size={18} />}>
                Mes messages
              </MenuItem>
              <MenuItem py={2.5} icon={<FiSettings size={18} />}>
                Paramètres
              </MenuItem>
              
              <MenuDivider />
              
              <MenuItem
                py={2.5}
                icon={<FiLogOut size={18} />}
                color="red.500"
                _hover={{ bg: 'red.50', color: 'red.600' }}
                onClick={handleLogout}
              >
                Se déconnecter
              </MenuItem>
            </MenuList>
          </Menu>
          
          {/* Bouton Nouveau message (mobile) */}
          <IconButton
            display={{ base: 'flex', md: 'none' }}
            aria-label="Nouveau message"
            icon={<FiPlus />}
            colorScheme="blue"
            size="sm"
            isRound
          />
        </HStack>
      </Flex>

      {/* Drawer de recherche (mobile) */}
      <Drawer isOpen={isOpen} placement="top" onClose={onClose}>
        <DrawerOverlay />
        <DrawerContent>
          <DrawerHeader borderBottomWidth="1px">Rechercher</DrawerHeader>
          <DrawerBody p={4}>
            <form onSubmit={handleSearch}>
              <InputGroup size="lg">
                <InputLeftElement pointerEvents="none" color="gray.500">
                  <FiSearch />
                </InputLeftElement>
                <Input
                  type="text"
                  placeholder="Rechercher des conversations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                />
              </InputGroup>
            </form>
            
            <Box mt={4}>
              <Text fontSize="sm" color="gray.500" mb={2}>
                Suggestions
              </Text>
              <VStack align="stretch" spacing={2}>
                {['Groupe de travail', 'Amis', 'Famille'].map((suggestion) => (
                  <Button
                    key={suggestion}
                    variant="ghost"
                    justifyContent="flex-start"
                    onClick={() => {
                      setSearchQuery(suggestion);
                      onClose();
                    }}
                  >
                    {suggestion}
                  </Button>
                ))}
              </VStack>
            </Box>
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </Box>
  );
};

export default Navbar;
