import { useEffect, useRef, useState } from "react";
import { Box, Button, Heading, VStack, HStack, Image, Input, Text, Badge, Separator } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import { toaster } from "../../components/ui/toaster.jsx";
import { updateCurrentUser } from "../../redux/userSlice.js";
import { normalizePhone, PHONE_FORMAT_MESSAGE } from "../../utils/phone.js";

const statusColor = {
  pending: "gray",
  processing: "blue",
  shipped: "purple",
  delivered: "green",
  cancelled: "red",
};

const AVATAR_SIZE = 320;
const AVATAR_MAX_SOURCE_BYTES = 8 * 1024 * 1024;

// Crop the chosen photo to a square and shrink it before uploading, so the
// saved data URL stays small regardless of the original camera resolution.
function readAvatarFile(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please choose an image file."));
      return;
    }
    if (file.size > AVATAR_MAX_SOURCE_BYTES) {
      reject(new Error("Please choose an image smaller than 8 MB."));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    // `window.Image` is the browser loader; `Image` is also imported from
    // Chakra for rendering avatars, so the constructor must be qualified.
    const image = new window.Image();

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      if (!side) {
        reject(new Error("Could not read that image."));
        return;
      }

      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_SIZE;
      canvas.height = AVATAR_SIZE;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Could not process that image."));
        return;
      }

      // White background keeps transparent PNGs from turning black in JPEG.
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
      context.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        AVATAR_SIZE,
        AVATAR_SIZE,
      );

      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read that image."));
    };
    image.src = objectUrl;
  });
}

function ProfilePage() {
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: "",
    telephone: "",
    DOB: "",
    address: "",
  });
  const dispatch = useDispatch();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setLoading(false);
      return;
    }
    fetch("/api/users/me", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUser(data))
      .catch(() => setUser(null));

    fetch("/api/orders/my-orders", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : { orders: [] }))
      .then((data) => setOrders(data.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  const saveAvatar = async (avatar) => {
    const token = localStorage.getItem("token");
    const res = await fetch("/api/users/me/avatar", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ avatar }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Could not save your picture.");
    }
    setUser((prev) => (prev ? { ...prev, avatar: data.avatar ?? avatar } : prev));
  };

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    // Reset so choosing the same file again still fires onChange.
    event.target.value = "";
    if (!file) return;

    setAvatarBusy(true);
    try {
      const avatar = await readAvatarFile(file);
      await saveAvatar(avatar);
      toaster.create({
        title: "Profile picture updated.",
        type: "success",
        duration: 3000,
      });
    } catch (error) {
      toaster.create({
        title: "Could not update picture",
        description: error.message || "Please try another image.",
        type: "error",
        duration: 4000,
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.avatar) return;
    setAvatarBusy(true);
    try {
      await saveAvatar("");
      toaster.create({
        title: "Profile picture removed.",
        type: "success",
        duration: 3000,
      });
    } catch (error) {
      toaster.create({
        title: "Could not remove picture",
        description: error.message || "Please try again.",
        type: "error",
        duration: 4000,
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const startEditingProfile = () => {
    setProfileForm({
      name: user?.name || "",
      telephone: user?.telephone || "",
      DOB: user?.DOB ? String(user.DOB).slice(0, 10) : "",
      address: user?.address || "",
    });
    setEditingProfile(true);
  };

  const handleProfileSave = async () => {
    const name = profileForm.name.trim();
    const telephone = profileForm.telephone.trim();
    if (!name || !telephone) {
      toaster.create({
        title: "Name and phone number are required.",
        type: "error",
        duration: 3000,
      });
      return;
    }

    const normalizedTelephone = normalizePhone(telephone);
    if (!normalizedTelephone) {
      toaster.create({
        title: "Invalid phone number",
        description: PHONE_FORMAT_MESSAGE,
        type: "error",
        duration: 5000,
      });
      return;
    }

    setSavingProfile(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch("/api/users/me", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name,
          telephone: normalizedTelephone,
          DOB: profileForm.DOB || "",
          address: profileForm.address.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Could not save your profile.");
      }

      const updated = data.user || {};
      setUser(updated);
      // Keep the navbar greeting in sync without a page reload.
      dispatch(updateCurrentUser({ name: updated.name }));
      setEditingProfile(false);
      toaster.create({
        title: "Profile updated.",
        type: "success",
        duration: 3000,
      });
    } catch (error) {
      toaster.create({
        title: "Could not update profile",
        description: error.message || "Please try again.",
        type: "error",
        duration: 4000,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) return <Text p={6}>Loading...</Text>;

  return (
    <Box maxW="6xl" mx="auto" p={6} className="anim-fade-in-up">
      <HStack gap={6} mb={8} wrap="wrap" align="flex-start">
        <VStack gap={2}>
          {user?.avatar ? (
            <Image
              src={user.avatar}
              alt={`${user?.name || "User"} profile picture`}
              rounded="full"
              boxSize="24"
              objectFit="cover"
              border="1px"
            />
          ) : (
            <Box
              boxSize="24"
              rounded="full"
              border="1px"
              display="flex"
              alignItems="center"
              justifyContent="center"
              bg="white"
              _dark={{ bg: "gray.800" }}
            >
              <Text fontSize="3xl">{user?.name?.[0]?.toUpperCase() || "?"}</Text>
            </Box>
          )}

          <HStack gap={1}>
            <Button
              size="xs"
              variant="outline"
              onClick={() => avatarInputRef.current?.click()}
              loading={avatarBusy}
            >
              {user?.avatar ? "Change picture" : "Add picture"}
            </Button>
            {user?.avatar && (
              <Button
                size="xs"
                variant="ghost"
                colorPalette="red"
                onClick={handleRemoveAvatar}
                disabled={avatarBusy}
              >
                Remove
              </Button>
            )}
          </HStack>

          <Input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleAvatarChange}
            hidden
            aria-label="Upload profile picture"
          />
          <Text fontSize="xs" color="gray.500" textAlign="center" maxW="44">
            JPG, PNG, WebP or GIF · up to 8 MB
          </Text>
        </VStack>

        <Box>
          <Heading size="lg">{user?.name || "User"}</Heading>
          <Text color="gray.500" capitalize>
            {user?.role || "Client"}
          </Text>
        </Box>
      </HStack>

      <Box
        display="grid"
        gridTemplateColumns={{ base: "1fr", md: "repeat(2, 1fr)" }}
        gap={6}
      >
        <Box bg="white" _dark={{ bg: "gray.800" }} p={6} rounded="lg" shadow="md">
          <HStack justify="space-between" align="center" mb={4} gap={3} wrap="wrap">
            <Heading size="md">Profile Information</Heading>
            {!editingProfile && (
              <Button size="xs" variant="outline" onClick={startEditingProfile}>
                Edit profile
              </Button>
            )}
          </HStack>

          {editingProfile ? (
            <VStack align="stretch" gap={3}>
              <Box>
                <Text fontSize="sm" fontWeight="600" mb={1}>
                  Name
                </Text>
                <Input
                  size="sm"
                  value={profileForm.name}
                  maxLength={80}
                  aria-label="Name"
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, name: e.target.value })
                  }
                />
              </Box>

              <Box>
                <Text fontSize="sm" fontWeight="600" mb={1}>
                  Email
                </Text>
                <Input
                  size="sm"
                  value={user?.email || ""}
                  disabled
                  aria-label="Email"
                />
                <Text fontSize="xs" color="gray.500" mt={1}>
                  Email is used to sign in and can't be changed here.
                </Text>
              </Box>

              <Box>
                <Text fontSize="sm" fontWeight="600" mb={1}>
                  Phone
                </Text>
                <Input
                  size="sm"
                  type="tel"
                  value={profileForm.telephone}
                  maxLength={30}
                  placeholder="+961 70 123 456"
                  aria-label="Phone"
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, telephone: e.target.value })
                  }
                />
                <Text fontSize="xs" color="gray.500" mt={1}>
                  Include the country code (e.g. +961 for Lebanon).
                </Text>
              </Box>

              <Box>
                <Text fontSize="sm" fontWeight="600" mb={1}>
                  Address
                </Text>
                <Input
                  size="sm"
                  value={profileForm.address}
                  maxLength={300}
                  placeholder="Street, city, country"
                  aria-label="Address"
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, address: e.target.value })
                  }
                />
              </Box>

              <Box>
                <Text fontSize="sm" fontWeight="600" mb={1}>
                  Date of birth
                </Text>
                <Input
                  size="sm"
                  type="date"
                  value={profileForm.DOB}
                  max={new Date().toISOString().slice(0, 10)}
                  aria-label="Date of birth"
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, DOB: e.target.value })
                  }
                />
              </Box>

              <HStack gap={2}>
                <Button
                  size="sm"
                  colorPalette="blue"
                  onClick={handleProfileSave}
                  loading={savingProfile}
                >
                  Save changes
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditingProfile(false)}
                  disabled={savingProfile}
                >
                  Cancel
                </Button>
              </HStack>
            </VStack>
          ) : (
            <>
              <Text>
                <strong>Name:</strong> {user?.name || "-"}
              </Text>
              <Text>
                <strong>Email:</strong> {user?.email || "-"}
              </Text>
              <Text>
                <strong>Phone:</strong> {user?.telephone || "-"}
              </Text>
              <Text>
                <strong>Address:</strong> {user?.address || "-"}
              </Text>
              <Text>
                <strong>DOB:</strong>{" "}
                {user?.DOB
                  ? new Date(user.DOB).toLocaleDateString(undefined, {
                      timeZone: "UTC",
                    })
                  : "-"}
              </Text>
            </>
          )}
        </Box>

        <Box bg="white" _dark={{ bg: "gray.800" }} p={6} rounded="lg" shadow="md">
          <Heading size="md" mb={4}>
            Quick links
          </Heading>
          <VStack align="stretch" gap={3}>
            <Link to="/track">
              <Button w="full" variant="outline">Track an order</Button>
            </Link>
            <Link to="/documentation">
              <Button w="full" variant="outline">Documentation</Button>
            </Link>
            <Link to="/contact">
              <Button w="full" variant="outline">Contact support</Button>
            </Link>
          </VStack>
        </Box>

        <Box
          bg="white"
          _dark={{ bg: "gray.800" }}
          p={6}
          rounded="lg"
          shadow="md"
          gridColumn={{ md: "1 / -1" }}
        >
          <Heading size="md" mb={4}>
            Purchase History
          </Heading>
          {orders.length === 0 ? (
            <Text color="gray.500">No purchases yet.</Text>
          ) : (
            <VStack align="stretch" gap={4}>
              {orders.map((order) => (
                <Box key={order._id} p={4} rounded="lg" border="1px solid" borderColor="gray.200" _dark={{ borderColor: "gray.700" }}>
                  <HStack justify="space-between" mb={3} wrap="wrap" gap={2}>
                    <Box>
                      <Text fontSize="sm" color="gray.500">#{order.trackingNumber}</Text>
                      <Text fontSize="xs" color="gray.500">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </Text>
                    </Box>
                    <Badge colorPalette={statusColor[order.status] || "gray"} rounded="full" px={2}>
                      {order.status}
                    </Badge>
                  </HStack>
                  {order.items.map((item) => (
                    <FlexRow key={item._id} item={item} />
                  ))}
                  <Separator my={3} />
                  <HStack justify="space-between">
                    <Text fontSize="sm" color="gray.500">Total</Text>
                    <Text fontWeight="bold">${order.total}</Text>
                  </HStack>
                </Box>
              ))}
            </VStack>
          )}
        </Box>
      </Box>
    </Box>
  );
}

function FlexRow({ item }) {
  return (
    <HStack gap={3} mb={1}>
      <Box
        bgImage={`url(${item.image})`}
        bgSize="cover"
        bgPosition="center"
        boxSize="40px"
        rounded="md"
        flexShrink={0}
      />
      <Box flex="1">
        <Text fontSize="sm" fontWeight="600">{item.name}</Text>
        <Text fontSize="xs" color="gray.500">Qty {item.quantity}</Text>
      </Box>
      <Text fontSize="sm" fontWeight="600">${item.price * item.quantity}</Text>
    </HStack>
  );
}

export default ProfilePage;