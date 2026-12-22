import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { User } from './entities/user.entity';
import { NotFoundException, ConflictException } from '@nestjs/common';

describe('UsersService', () => {
  let service: UsersService;
  let mockRepository: any;

  const mockUser: User = {
    id: 1,
    name: 'Breno Piropo',
    email: 'breno@email.com',
    password: 'hashedpassword',
    createdAt: new Date(),
    books: [],
    theme: 'dark', publicProfile: false, readingRankingEnabled: false,
    dailyGoalPages: 20,
    clubNotificationsEnabled: true,
    readingRemindersEnabled: true,
  };

  beforeEach(async () => {
    mockRepository = {
      create: jest.fn().mockReturnValue(mockUser),
      save: jest.fn().mockResolvedValue(mockUser),
      findOne: jest.fn().mockResolvedValue(null),
      merge: jest.fn().mockReturnValue(mockUser),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('deve estar definido', () => {
    expect(service).toBeDefined();
  });

  it('deve criar um novo usuario se email nao existir', async () => {
    mockRepository.findOne.mockResolvedValue(null);
    const dto = { name: 'Breno', email: 'breno@email.com', password: '123' };
    const result = await service.create(dto);
    expect(result).not.toHaveProperty('password');
    expect(result.id).toBe(mockUser.id);
  });

  it('deve lancar ConflictException se o email ja existir', async () => {
    mockRepository.findOne.mockResolvedValue(mockUser);
    const dto = { name: 'Breno', email: 'breno@email.com', password: '123' };
    await expect(service.create(dto)).rejects.toThrow(ConflictException);
  });

  it('deve buscar usuario por ID', async () => {
    mockRepository.findOne.mockResolvedValue(mockUser);
    const result = await service.findOne(1);
    expect(result).not.toHaveProperty('password');
    expect(result.id).toBe(mockUser.id);
  });

  it('deve lancar NotFoundException se usuario nao existir', async () => {
    mockRepository.findOne.mockResolvedValue(null);
    await expect(service.findOne(99)).rejects.toThrow(NotFoundException);
  });
});
