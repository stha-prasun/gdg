from pathlib import Path
import dotenv
from pydantic import BaseModel, Field
from langchain_core.documents import Document
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage
from langchain_core.prompts import ChatPromptTemplate, HumanMessagePromptTemplate
from pypdf import PdfReader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_groq import ChatGroq

dotenv.load_dotenv()

# Load the PDF file
BASE_DIR = Path(__file__).resolve().parent
pdf_path = BASE_DIR / "symptoms.pdf"
reader = PdfReader(pdf_path)

model = HuggingFaceEmbeddings(
    model_name="sentence-transformers/all-MiniLM-L6-v2",
    encode_kwargs={"normalize_embeddings": True},
)

vectorStore = Chroma(
    collection_name="medical_data",
    embedding_function=model,
    persist_directory=str(BASE_DIR / "chroma"),
    collection_metadata={"hnsw:space": "cosine"},
)

llm = ChatGroq(
    model="openai/gpt-oss-120b",
    temperature=0.2,
)

# Structured output schema
class MedicalAnswer(BaseModel):
    answer: str = Field(description="Answer based only on the provided context")
    possible_conditions: list[str] = Field(
        description="Conditions mentioned in the context that match the symptoms"
    )
    found_in_context: bool = Field(
        description="True if the context contained the answer, otherwise False"
    )


# System, human and assistant messages (the human/assistant pair is a one-shot example)
prompt = ChatPromptTemplate.from_messages(
    [
        SystemMessage(
            content=(
                "You are a medical information assistant. "
                "Answer ONLY from the provided context. "
                "If the context does not contain the answer, set found_in_context to false "
                "and say you don't know. Do not diagnose or invent information."
            )
        ),
        HumanMessage(
            content="Context:\nFever and chills are common in flu.\n\nQuestion: What causes chills?"
        ),
        AIMessage(
            content=(
                '{"answer": "The context links chills to flu.", '
                '"possible_conditions": ["Flu"], '
                '"found_in_context": true}'
            )
        ),
        # The real question: {context} and {question} are filled in when the chain is invoked
        HumanMessagePromptTemplate.from_template(
            "Context:\n{context}\n\nQuestion: {question}"
        ),
    ]
)

# Structured LLM: returns a MedicalAnswer object directly
structured_llm = llm.with_structured_output(MedicalAnswer)

# Chain: prompt -> structured LLM
chain = prompt | structured_llm

print(f"\nTotal pages in PDF: {len(reader.pages)}")

# Create one LangChain Document per PDF page
pages = []
for page_num, page in enumerate(reader.pages):
    text = page.extract_text() or ""
    if text.strip():  # Skip blank/image-only pages
        pages.append(
            Document(
                page_content=text,
                metadata={
                    "source": str(pdf_path),  # Convert Path object to string
                    "page": page_num,
                    "page_label": page_num + 1,
                },
            )
        )

# Chunking
splitter = RecursiveCharacterTextSplitter.from_tiktoken_encoder(
    chunk_size=110, chunk_overlap=10
)

chunks = splitter.split_documents(pages)

print(f"\nExtracted {len(pages)} pages -> Created {len(chunks)} chunks")
print("Sample metadata:")
for key, value in chunks[0].metadata.items():
    print(f"   {key}: {value}")

vectorStore.add_documents(chunks)

query = input("\nEnter your question: ")

retrieved_chunks = vectorStore.similarity_search_with_score(query, k=3)

print(f"\nTop {len(retrieved_chunks)} results for: '{query}'")
print("=" * 60)
for rank, (doc, score) in enumerate(retrieved_chunks, start=1):
    print(f"\nResult #{rank}")
    print(f"   Score (cosine distance): {score:.4f}")
    print(f"   Page: {doc.metadata.get('page_label')}")
    print(f"   Source: {doc.metadata.get('source')}")
    print(f"   Content: {doc.page_content}")
    print("-" * 60)

# Build the context from the retrieved chunks and call the LLM
context = "\n\n".join(doc.page_content for doc, score in retrieved_chunks)

structured_answer = chain.invoke({"context": context, "question": query})

print("\nStructured answer")
print("=" * 60)
print(f"Answer: {structured_answer.answer}")
print(f"Possible conditions: {', '.join(structured_answer.possible_conditions) or 'None'}")
print(f"Found in context: {structured_answer.found_in_context}")
print("Sources (pages): " + ", ".join(
    str(doc.metadata.get("page_label")) for doc, score in retrieved_chunks
))