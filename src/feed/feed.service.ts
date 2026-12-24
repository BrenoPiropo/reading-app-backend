import { decodeCursor,encodeCursor,pageLimit,pageOf } from '../common/pagination';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from '../reviews/entities/review.entity';
import { Insight } from '../insights/entities/insight.entity';
import { Book } from '../books/entities/book.entity';

@Injectable()
export class FeedService {
  constructor(
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(Insight) private readonly insights: Repository<Insight>,
  ) {}

  async findAll() {
    // Only explicitly published content participates in the feed and its highlights.
    const [reviews, insights] = await Promise.all([
      this.reviews.find({ where: { isPublic: true }, relations: ['book', 'book.user'], order: { createdAt: 'DESC' }, take: 50 }),
      this.insights.find({ where: { isPublic: true }, relations: ['book', 'book.user'], order: { createdAt: 'DESC' }, take: 50 }),
    ]);
    const posts = [
      ...reviews.map(review => this.post('resenha', review.id, review.book, review.content || '', review.createdAt, review.rating)),
      ...insights.map(insight => this.post('insight', insight.id, insight.book, insight.content, insight.createdAt, 0)),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 50);

    const highlights = new Map<number, (typeof posts)[number]['book'] & { publicPostsCount: number }>();
    for (const post of posts) {
      const existing = highlights.get(post.book.id);
      if (existing) existing.publicPostsCount++;
      else highlights.set(post.book.id, { ...post.book, publicPostsCount: 1 });
    }
    return {
      posts: posts.map(({ createdAt, ...post }) => ({ ...post, createdAt: createdAt.toISOString() })),
      topBooks: [...highlights.values()].sort((a, b) => b.publicPostsCount - a.publicPostsCount).slice(0, 5),
    };
  }

  async page(rawLimit?:string,rawCursor?:string){
    const limit=pageLimit(rawLimit),c=decodeCursor(rawCursor,3);
    if(c&&(typeof c[0]!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/.test(c[0])||!['resenha','insight'].includes(String(c[1]))||typeof c[2]!=='number'||!Number.isSafeInteger(c[2])||c[2]<=0))throw new BadRequestException('Invalid cursor');
    type Row={kind:'resenha'|'insight';id:number;cursorDate:string;userId:number;name:string;avatarUrl?:string|null;bookId:number;title:string;author:string;coverUrl:string|null;rating:number;content:string;createdAt:Date};
    const sql=`SELECT post.kind,post.id,DATE_FORMAT(post.createdAt,'%Y-%m-%d %H:%i:%s.%f') cursorDate,post.createdAt,post.content,post.rating,b.id bookId,b.title,b.author,b.cover_url coverUrl,u.id userId,u.name,u.avatar_url avatarUrl
      FROM (SELECT 'resenha' kind,id,book_id,content,rating,created_at createdAt FROM reviews WHERE is_public=1
      UNION ALL SELECT 'insight' kind,id,book_id,content,0 rating,created_at createdAt FROM insights WHERE is_public=1) post JOIN books b ON b.id=post.book_id JOIN users u ON u.id=b.users_Id
      ${c?'WHERE (post.createdAt<? OR (post.createdAt=? AND (post.kind<? OR (post.kind=? AND post.id<?))))':''}
      ORDER BY post.createdAt DESC,post.kind DESC,post.id DESC LIMIT ?`;
    const rows:Row[]=await this.reviews.manager.query(sql,c?[c[0],c[0],c[1],c[1],c[2],limit+1]:[limit+1]);
    const page=pageOf(rows,limit,r=>encodeCursor([r.cursorDate,r.kind,r.id]));
    return {...page,items:page.items.map(r=>({id:r.kind+'-'+r.id,type:r.kind,user:{id:r.userId,name:r.name,...(r.avatarUrl?{avatarUrl:r.avatarUrl}:{})},book:{id:r.bookId,title:r.title,author:r.author,coverUrl:r.coverUrl},content:r.content,rating:r.rating,createdAt:r.createdAt.toISOString(),likes:0}))};
  }

  private post(type: 'resenha' | 'insight', id: number, book: Book, content: string, createdAt: Date, rating: number) {
    return {
      id: `${type}-${id}`,
      type,
      user: { id: book.user.id, name: book.user.name, ...(book.user.avatarUrl?{avatarUrl:book.user.avatarUrl}:{}) },
      book: { id: book.id, title: book.title, author: book.author, coverUrl: book.coverUrl },
      rating,
      content,
      likes: 0,
      createdAt,
    };
  }
}
