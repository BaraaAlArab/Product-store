import {Button, Container, Heading, Input, Textarea, VStack} from "@chakra-ui/react";
import {toaster} from "../components/ui/toaster.jsx";
import {useColorModeValue} from "../components/ui/color-mode";

import {useState} from "react";
import {useProductStore} from "../store/product.js";

function CreatePage() {
  const [newProduct, setNewProduct] = useState({
    name: "",
    price: "",
    image: "",
    description: "",
    category: "",
    stock: "",
    oldPrice: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const {createProduct} = useProductStore();
  const bg = useColorModeValue("white", "gray.800");

  const handleAddClick = async () => {
    if (!newProduct.name.trim() || !newProduct.image.trim()) {
      toaster.create({
        title: "Missing fields",
        description: "Product name and image URL are required.",
        type: "error",
        duration: 4000,
      });
      return;
    }
    // Number("") === 0, so validate the raw input before converting.
    if (String(newProduct.price).trim() === "" || !(Number(newProduct.price) > 0)) {
      toaster.create({
        title: "Invalid price",
        description: "Price must be greater than 0.",
        type: "error",
        duration: 4000,
      });
      return;
    }
    if (newProduct.stock !== "" && Number(newProduct.stock) < 0) {
      toaster.create({
        title: "Invalid stock",
        description: "Stock cannot be negative.",
        type: "error",
        duration: 4000,
      });
      return;
    }
    setSubmitting(true);
    try {
      const numericPrice = Number(newProduct.price);
      const numericStock = newProduct.stock === "" ? 0 : Number(newProduct.stock);
      const numericOldPrice = newProduct.oldPrice === "" ? undefined : Number(newProduct.oldPrice);

      const {success, message} = await createProduct({
        ...newProduct,
        price: numericPrice,
        stock: numericStock,
        oldPrice: numericOldPrice,
      });

      if (success) {
        toaster.create({
          title: "Product created.",
          description: message || "Your product was successfully added.",
          type: "success",
          duration: 5000,
          isClosable: true,
        });
        setNewProduct({name: "", price: "", image: "", description: "", category: "", stock: "", oldPrice: ""});
      } else {
        toaster.create({
          title: "Error creating product.",
          description: message || "Something went wrong.",
          type: "error",
          duration: 5000,
          isClosable: true,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container maxW={"container.sm"} className="anim-fade-in-up">
      <VStack gap={8}>
        <Heading as={"h1"} size={"2xl"} textAlign={"center"} mb={8}>
          Create new Product
        </Heading>
        <VStack
          w={"full"}
          bg={bg}
          p={6}
          rounded={"lg"}
          shadow={"md"}
          gap={4}
        >
          <Input
            type="text"
            placeholder="Product Name"
            value={newProduct.name}
            onChange={(e) =>
              setNewProduct({...newProduct, name: e.target.value})
            }
          />
          <Input
            type="number"
            placeholder="Product price"
            value={newProduct.price}
            onChange={(e) =>
              setNewProduct({...newProduct, price: e.target.value})
            }
          />
          <Input
            type="number"
            min="0"
            placeholder="Old price before discount (optional, shows sale)"
            value={newProduct.oldPrice}
            onChange={(e) =>
              setNewProduct({...newProduct, oldPrice: e.target.value})
            }
          />
          <Input
            placeholder="Image URL"
            value={newProduct.image}
            onChange={(e) =>
              setNewProduct({...newProduct, image: e.target.value})
            }
          />
          <Input
            placeholder="Category"
            value={newProduct.category}
            onChange={(e) =>
              setNewProduct({...newProduct, category: e.target.value})
            }
          />
          <Input
            type="number"
            min="0"
            placeholder="Stock (units available)"
            value={newProduct.stock}
            onChange={(e) =>
              setNewProduct({...newProduct, stock: e.target.value})
            }
          />
          <Textarea
            placeholder="Description"
            value={newProduct.description}
            onChange={(e) =>
              setNewProduct({...newProduct, description: e.target.value})
            }
          />
          <Button colorPalette="blue" onClick={handleAddClick} w="full" loading={submitting}>
            Add Product
          </Button>
        </VStack>
      </VStack>
    </Container>
  );
}

export default CreatePage;
