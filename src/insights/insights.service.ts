import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Insight } from './entities/insight.entity';
import { CreateInsightDto } from './dto/create-insight.dto';
import { UpdateInsightDto } from './dto/update-insight.dto';
import { BooksService } from '../books/books.service';
@Injectable()
export class InsightsService {
  constructor(@InjectRepository(Insight) private readonly repository:Repository<Insight>,private readonly books:BooksService){}
  async create(dto:CreateInsightDto,userId:number){await this.books.assertOwnership(dto.bookId,userId);return this.repository.save(this.repository.create({bookId:dto.bookId,sessionId:dto.sessionId,page:dto.page??dto.pageNumber??null,content:dto.content||dto.quote||''}))}
  async findByBook(bookId:number,userId:number){await this.books.assertOwnership(bookId,userId);return this.repository.find({where:{bookId},order:{page:'ASC'}})}
  async findOne(id:number,userId:number){const item=await this.repository.findOne({where:{id}});if(!item)throw new NotFoundException('Insight não encontrado');await this.books.assertOwnership(item.bookId,userId);return item}
  async update(id:number,dto:UpdateInsightDto,userId:number){const item=await this.findOne(id,userId);return this.repository.save(this.repository.merge(item,{content:dto.content||dto.quote||item.content,page:dto.page??dto.pageNumber??item.page}))}
  async remove(id:number,userId:number){await this.repository.remove(await this.findOne(id,userId))}
}
