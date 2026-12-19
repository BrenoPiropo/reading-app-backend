import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BooksService } from './books.service';
import { Book, BookStatus } from './entities/book.entity';
import { NotFoundException } from '@nestjs/common';

describe('BooksService', () => {
  let service: BooksService;
  let mockRepository: any;

  const mockBook: Book = {
    id: 1,
    title: 'O Hobbit',
    author: 'J.R.R. Tolkien',
    totalPages: 310,
    currentPage: 0,
    status: BookStatus.READING,
    coverUrl: null,
    createdAt: new Date(),
    sessions: [],
    insights: [],
    review: null as any,
    user: null as any,
    userId: 1,
  };

  beforeEach(async () => {
    mockRepository = {
      create: jest.fn().mockReturnValue(mockBook),
      save: jest.fn().mockResolvedValue(mockBook),
      find: jest.fn().mockResolvedValue([mockBook]),
      findOne: jest.fn().mockResolvedValue(mockBook),
      merge: jest.fn().mockReturnValue(mockBook),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    const manager = { getRepository: () => mockRepository, transaction: async (_isolation: string, action: any) => action(manager) };
    mockRepository.manager = manager;
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BooksService,
        {
          provide: getRepositoryToken(Book),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<BooksService>(BooksService);
  });

  it('deve estar definido', () => {
    expect(service).toBeDefined();
  });

  it('deve criar um livro', async () => {
    const dto = { title: 'O Hobbit', author: 'J.R.R. Tolkien', totalPages: 310, userId: 1 };
    const result = await service.create(dto as any, 1);
    expect(result).toEqual(mockBook);
    expect(mockRepository.save).toHaveBeenCalled();
  });

  it('deve retornar todos os livros', async () => {
    const result = await service.findAll(1);
    expect(result).toEqual([mockBook]);
    expect(mockRepository.find).toHaveBeenCalled();
  });

  it('deve retornar um livro por ID', async () => {
    const result = await service.findOne(1, 1);
    expect(result).toEqual(mockBook);
  });

  it('deve lancar NotFoundException se o livro nao existir', async () => {
    mockRepository.findOne.mockResolvedValue(null);
    await expect(service.findOne(999, 1)).rejects.toThrow(NotFoundException);
  });

  it('deve remover um livro existente', async () => {
    mockRepository.findOne.mockResolvedValue(mockBook);
    await service.remove(1, 1);
    expect(mockRepository.remove).toHaveBeenCalledWith(mockBook);
  });
});
